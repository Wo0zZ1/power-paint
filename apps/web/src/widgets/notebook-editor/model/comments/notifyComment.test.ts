import { notifyComment } from "./notifyComment";

test("ожидает синхронизации и отправляет только идентификаторы", async () => {
  jest.useFakeTimers();
  try {
    const send = jest
      .fn()
      .mockResolvedValueOnce({ status: 409 })
      .mockResolvedValue({ ok: true });
    const request = notifyComment("page", "thread", "message", send);
    await jest.runAllTimersAsync();
    await request;
    expect(send).toHaveBeenCalledTimes(2);
    expect(send).toHaveBeenLastCalledWith(
      "/api/notebook-pages/page/notifications",
      expect.objectContaining({
        body: JSON.stringify({ threadId: "thread", messageId: "message" }),
      }),
    );
  } finally {
    jest.useRealTimers();
  }
});
