import { once } from "node:events";
import type { AddressInfo } from "node:net";

import { defaultNotificationPreferences } from "@power-paint/contracts";

import { createApp } from "./api";

test("настройки привязаны к текущему аккаунту, гостевой запрос и подмена получателя отклоняются", async () => {
  const query = jest.fn().mockResolvedValue({ rows: [] });
  const server = createApp({ query } as never).listen(0, "127.0.0.1");
  try {
    await once(server, "listening");
    const endpoint =
      "http://127.0.0.1:" +
      (server.address() as AddressInfo).port +
      "/api/notifications/preferences";
    const actor = crypto.randomUUID();
    const headers = { "x-user-id": actor, "content-type": "application/json" };
    expect((await fetch(endpoint)).status).toBe(401);
    const put = (settings: object) =>
      fetch(endpoint, {
        method: "PUT",
        headers,
        body: JSON.stringify(settings),
      });
    expect(
      (
        await put({
          ...defaultNotificationPreferences,
          recipientId: crypto.randomUUID(),
        })
      ).status,
    ).toBe(400);
    expect(query).not.toHaveBeenCalled();
    const response = await fetch(endpoint, { headers });
    expect(response.headers.get("cache-control")).toContain("no-store");
    expect(await response.json()).toEqual(defaultNotificationPreferences);
    const updated = {
      ...defaultNotificationPreferences,
      access: { email: true, inApp: false },
    };
    expect(await (await put(updated)).json()).toEqual(updated);
    expect(query.mock.calls.at(-1)[1]).toEqual([actor, updated]);
  } finally {
    server.closeAllConnections();
    server.close();
  }
});
