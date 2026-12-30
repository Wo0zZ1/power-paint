import { once } from "node:events";
import type { AddressInfo } from "node:net";

import { createApp } from "./api";

test("лента отклоняет гостя, битый курсор и чужой идентификатор при чтении", async () => {
  const query = jest.fn().mockResolvedValue({ rows: [] });
  const server = createApp({ query } as never).listen(0, "127.0.0.1");
  try {
    await once(server, "listening");
    const root =
      "http://127.0.0.1:" +
      (server.address() as AddressInfo).port +
      "/api/notifications";
    const actor = crypto.randomUUID(),
      id = crypto.randomUUID();
    const headers = { "x-user-id": actor };
    expect((await fetch(root + "/feed")).status).toBe(401);
    expect((await fetch(root + "/feed?cursor=oops", { headers })).status).toBe(
      400,
    );
    expect(query).not.toHaveBeenCalled();
    expect(
      (await fetch(root + "/" + id + "/read", { method: "POST", headers }))
        .status,
    ).toBe(204);
    expect(query.mock.calls[0][1]).toEqual([actor, id]);
    expect(
      (await fetch(root + "/read-all", { method: "POST", headers })).status,
    ).toBe(204);
    expect(query.mock.calls[1][1]).toEqual([actor, null]);
  } finally {
    server.closeAllConnections();
    server.close();
  }
});
