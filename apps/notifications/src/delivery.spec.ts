import { deliver, type Delivery, type DeliveryServices } from "./delivery";
import { message } from "./message";

const job: Delivery = {
  id: "e1",
  recipientId: "user",
  kind: "board_reminder",
  attempts: 1,
  lease: "lease",
  expiresAt: new Date("2099-01-30T00:00:00Z"),
};
const services = (): jest.Mocked<DeliveryServices> => ({
  recipient: jest
    .fn()
    .mockResolvedValue({ email: "user@example.com", locale: "ru" }),
  current: jest.fn().mockResolvedValue(true),
  send: jest.fn().mockResolvedValue(undefined),
  finish: jest.fn().mockResolvedValue(undefined),
  retry: jest.fn().mockResolvedValue(undefined),
});

test("два удаления одного владельца доставляются отдельно", async () => {
  const api = services();
  await deliver({ ...job, kind: "board_deleted", expiresAt: null }, api);
  await deliver(
    { ...job, id: "e2", kind: "board_deleted", expiresAt: null },
    api,
  );
  expect(api.send).toHaveBeenCalledTimes(2);
  expect(api.finish).toHaveBeenCalledTimes(2);
});

test("восстановление во время запроса получателя отменяет письмо", async () => {
  const api = services();
  api.recipient.mockImplementationOnce(async () => {
    api.current.mockResolvedValue(false);
    return { email: "user@example.com", locale: "de" };
  });
  await deliver(job, api);
  expect(api.send).not.toHaveBeenCalled();
  expect(api.retry).not.toHaveBeenCalled();
});

test("при недоступности почты запланирован повтор, задание не подтверждено", async () => {
  const api = services();
  api.send.mockRejectedValueOnce(new Error("offline"));
  await deliver(job, api);
  expect(api.retry).toHaveBeenCalledWith(job, 60);
  expect(api.finish).not.toHaveBeenCalled();
});

test("ошибка подтверждения после отправки не вызывает немедленную повторную отправку", async () => {
  const api = services();
  api.finish.mockRejectedValueOnce(new Error("lost lease"));
  await expect(deliver(job, api)).rejects.toThrow("lost lease");
  expect(api.retry).not.toHaveBeenCalled();
  expect(api.send).toHaveBeenCalledTimes(1);
});

test("просроченное напоминание и удалённый получатель не вызывают отправку", async () => {
  const api = services();
  await deliver({ ...job, expiresAt: new Date(0) }, api);
  api.recipient.mockResolvedValue(null);
  await deliver(job, api);
  expect(api.send).not.toHaveBeenCalled();
  expect(api.finish).toHaveBeenCalledTimes(2);
});

test.each(["ru", "en", "de", "fr"] as const)(
  "письмо на языке %s содержит путь к корзине и стабильный идентификатор",
  (locale) => {
    const mail = message(job, locale, "https://paint.test");
    expect(mail.html).toContain("https://paint.test/dashboard?panel=trash");
    expect(mail.text).toContain("2099");
    expect(mail.messageId).toBe(
      message({ ...job, attempts: 3 }, locale, "https://paint.test").messageId,
    );
    expect(mail.html).not.toContain("user@example.com");
  },
);
