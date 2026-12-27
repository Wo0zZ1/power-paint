import { hashValue } from "../lib/hash";

import { SignupService } from "./signup.service";

// Шаблоны писем тянут ESM-пакеты, которые Jest не грузит, а тесту важен
// не текст письма.
jest.mock("../email/templates/signup", () => ({ SignupEmail: jest.fn() }));
jest.mock("../email/mailer.service", () => ({ MailerService: jest.fn() }));

describe("SignupService", () => {
  test("Код к регистрации, которой уже нет, отклоняется как неверный, а не падает", async () => {
    const signups = { incrementAttempts: jest.fn().mockResolvedValue(null) };

    const service = new SignupService(
      signups as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
    );

    await expect(service.verify("stale", "123456")).rejects.toThrow(
      "auth.errors.invalid_email_code",
    );
  });

  test("Повторная отправка кода для регистрации, которой уже нет, отклоняется понятной ошибкой", async () => {
    const signups = { refreshCode: jest.fn().mockResolvedValue(null) };

    const service = new SignupService(
      signups as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
    );

    await expect(service.resend("stale")).rejects.toThrow(
      "auth.errors.verification_not_started",
    );
  });

  test("Если профиль не создался, должен убрать и профиль, и учётную запись", async () => {
    const signups = {
      incrementAttempts: jest.fn().mockResolvedValue({
        email: "user@example.com",
        passwordHash: "hash",
        firstName: "Ivan",
        lastName: "Ivanov",
        image: null,
        phone: null,
        locale: "ru",
        preferredColor: null,
        codeHash: hashValue("123456"),
        expiresAt: new Date(Date.now() + 60_000),
        attempts: 1,
      }),
      createAccount: jest
        .fn()
        .mockResolvedValue({ id: "user-1", email: "user@example.com" }),
      deleteAccount: jest.fn().mockResolvedValue(undefined),
    };
    // Таймаут: users мог создать профиль, но ответ до auth не дошёл.
    const users = {
      createProfile: jest.fn().mockRejectedValue(new Error("timeout")),
      deleteProfile: jest.fn().mockResolvedValue(undefined),
    };

    const service = new SignupService(
      signups as never,
      {} as never,
      users as never,
      {} as never,
      {} as never,
    );

    await expect(service.verify("verification-1", "123456")).rejects.toThrow(
      "timeout",
    );

    expect(users.deleteProfile).toHaveBeenCalledWith("user-1");
    expect(signups.deleteAccount).toHaveBeenCalledWith("user-1");
  });
});

describe("Тема письма регистрации в локали пользователя", () => {
  const buildMailerService = (locale: string) => {
    const signups = {
      findAccountByEmail: jest.fn().mockResolvedValue(null),
      upsertPending: jest
        .fn()
        .mockImplementation((_email, data) =>
          Promise.resolve({
            email: data.email,
            firstName: data.firstName,
            locale,
          }),
        ),
    };
    const mailer = { send: jest.fn().mockResolvedValue(undefined) };

    const service = new SignupService(
      signups as never,
      mailer as never,
      {} as never,
      {} as never,
      {} as never,
    );

    return { service, mailer };
  };

  test("Немецкий пользователь получает немецкую тему письма", async () => {
    const { service, mailer } = buildMailerService("de");

    await service.start({
      email: "anna@example.com",
      password: "password123",
      firstName: "Anna",
      lastName: "B",
      locale: "de",
    } as Parameters<SignupService["start"]>[0]);

    expect(mailer.send).toHaveBeenCalledWith(
      expect.objectContaining({
        subject: "Bestätige deine E-Mail-Adresse",
      }),
    );
  });

  test("Русский пользователь получает русскую тему письма, а не английскую заглушку", async () => {
    const { service, mailer } = buildMailerService("ru");

    await service.start({
      email: "ivan@example.com",
      password: "password123",
      firstName: "Ivan",
      lastName: "I",
      locale: "ru",
    } as Parameters<SignupService["start"]>[0]);

    expect(mailer.send).toHaveBeenCalledWith(
      expect.objectContaining({ subject: "Подтвердите ваш email адрес" }),
    );
  });
});
