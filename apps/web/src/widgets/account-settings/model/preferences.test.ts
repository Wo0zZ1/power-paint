import {
  defaultNotificationPreferences,
  type NotificationPreferences,
} from "@power-paint/contracts";

import {
  loadNotificationPreferences,
  saveNotificationPreferences,
} from "./preferences";

const ok = (data: unknown) => ({
  ok: true,
  json: jest.fn().mockResolvedValue(data),
});

describe("notification preferences", () => {
  test("Старое отключение упоминаний действует на оба новых канала", async () => {
    const current: NotificationPreferences = {
      ...defaultNotificationPreferences,
      mentions: { inApp: true, email: true },
      replies: { inApp: true, email: true },
    };
    const send = jest
      .fn()
      .mockResolvedValueOnce(ok(current))
      .mockResolvedValueOnce(ok({ mentions: false, replies: true }));

    const result = await loadNotificationPreferences(send);

    expect(send.mock.calls.map(([url]) => url)).toEqual([
      "/api/notifications/preferences",
      "/api/notebook-pages/notifications/preferences",
    ]);
    expect(result).toEqual({
      ...current,
      mentions: { inApp: false, email: false },
    });
  });

  test("Сохранение синхронизирует старые настройки с любым включённым каналом", async () => {
    const data: NotificationPreferences = {
      ...defaultNotificationPreferences,
      mentions: { inApp: false, email: false },
      replies: { inApp: false, email: true },
    };
    const send = jest
      .fn()
      .mockResolvedValueOnce(ok(data))
      .mockResolvedValueOnce(ok({ mentions: false, replies: true }));

    await expect(saveNotificationPreferences(data, send)).resolves.toEqual(
      data,
    );
    expect(send).toHaveBeenNthCalledWith(
      1,
      "/api/notifications/preferences",
      expect.objectContaining({ method: "PUT", body: JSON.stringify(data) }),
    );
    expect(send).toHaveBeenNthCalledWith(
      2,
      "/api/notebook-pages/notifications/preferences",
      expect.objectContaining({
        method: "PUT",
        body: JSON.stringify({ mentions: false, replies: true }),
      }),
    );
  });

  test("Ошибка нового API не меняет старые настройки", async () => {
    const send = jest.fn().mockResolvedValue({ ok: false });

    await expect(
      saveNotificationPreferences(defaultNotificationPreferences, send),
    ).rejects.toThrow("Cannot save notification preferences");
    expect(send).toHaveBeenCalledTimes(1);
  });
});
