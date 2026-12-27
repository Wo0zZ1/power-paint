import { notifyComment } from "./notifyComment";

describe("notifyComment retries", () => {
  let warn: jest.SpiedFunction<typeof console.warn>;

  beforeEach(() => {
    jest.useFakeTimers();
    warn = jest.spyOn(console, "warn").mockImplementation(() => {});
  });

  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  test("не повторяет запрос после ответа 403", async () => {
    const send = jest.fn().mockResolvedValue({ ok: false, status: 403 });

    await notifyComment("page", "thread", "message", send);

    expect(send).toHaveBeenCalledTimes(1);
    expect(warn).toHaveBeenCalledTimes(1);
    expect(jest.getTimerCount()).toBe(0);
  });

  test("повторяет запрос через 300 мс после ответа 503", async () => {
    const send = jest
      .fn()
      .mockResolvedValueOnce({ ok: false, status: 503 })
      .mockResolvedValue({ ok: true, status: 200 });

    const request = notifyComment("page", "thread", "message", send);
    expect(send).toHaveBeenCalledTimes(1);
    await jest.advanceTimersByTimeAsync(300);
    await request;

    expect(send).toHaveBeenCalledTimes(2);
    expect(warn).not.toHaveBeenCalled();
  });

  test("повторяет запрос после сетевой ошибки", async () => {
    const send = jest
      .fn()
      .mockRejectedValueOnce(new Error("Offline"))
      .mockResolvedValue({ ok: true, status: 200 });

    const request = notifyComment("page", "thread", "message", send);
    await jest.runAllTimersAsync();
    await request;

    expect(send).toHaveBeenCalledTimes(2);
    expect(warn).not.toHaveBeenCalled();
  });

  test("делает четыре попытки при постоянном 409 с задержками 300, 1200 и 3000 мс", async () => {
    const send = jest.fn().mockResolvedValue({ ok: false, status: 409 });

    const request = notifyComment("page", "thread", "message", send);
    expect(send).toHaveBeenCalledTimes(1);

    await jest.advanceTimersByTimeAsync(299);
    expect(send).toHaveBeenCalledTimes(1);
    await jest.advanceTimersByTimeAsync(1);
    expect(send).toHaveBeenCalledTimes(2);

    await jest.advanceTimersByTimeAsync(1199);
    expect(send).toHaveBeenCalledTimes(2);
    await jest.advanceTimersByTimeAsync(1);
    expect(send).toHaveBeenCalledTimes(3);

    await jest.advanceTimersByTimeAsync(2999);
    expect(send).toHaveBeenCalledTimes(3);
    await jest.advanceTimersByTimeAsync(1);
    await request;

    expect(send).toHaveBeenCalledTimes(4);
    expect(warn).toHaveBeenCalledTimes(1);
    expect(jest.getTimerCount()).toBe(0);
  });
});
