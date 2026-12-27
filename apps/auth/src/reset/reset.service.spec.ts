import { hashValue } from "../lib/hash";

import { ResetService } from "./reset.service";

// Шаблоны писем тянут ESM-пакеты, которые Jest не грузит, а тесту важен
// не текст письма.
jest.mock("../email/templates/reset", () => ({
  ResetPasswordEmail: jest.fn(),
}));
jest.mock("../email/mailer.service", () => ({ MailerService: jest.fn() }));

const build = () => {
  const resets = {
    findAccountByEmail: jest
      .fn()
      .mockResolvedValue({ id: "user-1", email: "user@example.com" }),
    upsert: jest.fn().mockResolvedValue({ id: "reset-1" }),
    findById: jest.fn().mockResolvedValue({
      id: "reset-1",
      userId: "user-1",
      codeHash: hashValue("reset-token"),
      expiresAt: new Date(Date.now() + 60_000),
    }),
    applyNewPassword: jest.fn().mockResolvedValue(["session-1", "session-2"]),
    incrementAttempts: jest.fn(),
    replaceCode: jest.fn(),
  };

  // Письмо, которое никогда не уходит: ответ, ждущий его, не вернётся вовсе.
  const mailer = { send: jest.fn(() => new Promise(() => undefined)) };
  const users = { getProfile: jest.fn().mockResolvedValue(null) };
  const events = { sessionsRevoked: jest.fn() };

  const service = new ResetService(
    resets as never,
    mailer as never,
    users as never,
    events as never,
  );

  return { service, resets, events };
};

describe("ResetService", () => {
  test("Запрос сброса не должен ждать письма - иначе время ответа выдаёт, есть ли адрес", async () => {
    const { service } = build();

    await expect(service.request("user@example.com")).resolves.toEqual({
      resetId: "reset-1",
    });
  }, 1_000);

  test("Код к сбросу, которого нет, отклоняется как неверный - иначе ответ выдаёт, что адрес не зарегистрирован", async () => {
    const { service, resets } = build();
    resets.incrementAttempts.mockResolvedValue(null);

    await expect(service.verifyCode("unknown", "123456")).rejects.toThrow(
      "auth.errors.invalid_email_code",
    );
  });

  test("Повторная отправка кода для сброса, которого нет, отвечает успехом", async () => {
    const { service, resets } = build();
    resets.replaceCode.mockResolvedValue(null);

    await expect(service.resend("unknown")).resolves.toEqual({ ok: true });
  });

  test("Смена пароля должна сообщать об отозванных сессиях, чтобы шлюз забыл их", async () => {
    const { service, events } = build();

    await service.updatePassword("reset-1", "reset-token", "new password 123");

    expect(events.sessionsRevoked).toHaveBeenCalledWith({
      sessionTokens: ["session-1", "session-2"],
    });
  });
});

describe("Тема письма сброса пароля в локали профиля", () => {
  const buildProfileService = (
    profile: { name: string; locale: string } | null,
  ) => {
    const resets = {
      replaceCode: jest
        .fn()
        .mockResolvedValue({ userId: "user-1", id: "reset-1" }),
      findAccountByEmail: jest
        .fn()
        .mockResolvedValue({ id: "user-1", email: "user@example.com" }),
      upsert: jest.fn().mockResolvedValue({ id: "reset-1" }),
    };
    const mailer = { send: jest.fn().mockResolvedValue(undefined) };
    const users = { getProfile: jest.fn().mockResolvedValue(profile) };
    const events = { sessionsRevoked: jest.fn() };

    const service = new ResetService(
      resets as never,
      mailer as never,
      users as never,
      events as never,
    );

    return { service, mailer };
  };

  test("Немецкий профиль получает немецкую тему сброса пароля", async () => {
    const { service, mailer } = buildProfileService({
      name: "Anna",
      locale: "de",
    });

    await service.resend("reset-1");

    expect(mailer.send).toHaveBeenCalledWith(
      expect.objectContaining({ subject: "Passwort zurücksetzen" }),
    );
  });

  test("Русский профиль получает русскую тему сброса пароля", async () => {
    const { service, mailer } = buildProfileService({
      name: "Иван",
      locale: "ru",
    });

    await service.resend("reset-1");

    expect(mailer.send).toHaveBeenCalledWith(
      expect.objectContaining({ subject: "Сброс пароля" }),
    );
  });

  test("Недоступный профиль сохраняет английскую тему и английское письмо", async () => {
    const { service, mailer } = buildProfileService(null);

    await service.request("user@example.com");
    await new Promise((resolve) => setImmediate(resolve));

    expect(mailer.send).toHaveBeenCalledWith(
      expect.objectContaining({ subject: "Reset your password" }),
    );
  });
});
