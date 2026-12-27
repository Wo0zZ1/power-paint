jest.mock("../pool", () => ({ getPool: jest.fn() }));

import type { storePayload } from "@hocuspocus/server";
import { Doc } from "yjs";

import { getPool } from "../pool";
import { postgresDatabase } from "./database";
import { dispatchPageChanges } from "./page-change-dispatcher";

const notebookId = crypto.randomUUID();
const query = jest.fn();
const event = {
  page_id: notebookId,
  sequence: "9007199254740993",
  persisted_at: new Date("2026-12-26T12:00:00Z"),
  user_id: "editor",
  attempts: 1,
};
const store = (documentName: string) => postgresDatabase.configuration.store({
  documentName, document: new Doc(), state: Buffer.from([0, 0]), context: { userId: "editor" },
} as storePayload);

describe("Collab persistence notifications", () => {
  let notify: jest.SpiedFunction<typeof fetch>;
  beforeEach(() => {
    query.mockReset().mockResolvedValue(undefined);
    jest.mocked(getPool).mockReturnValue({ query } as unknown as ReturnType<typeof getPool>);
    notify = jest.spyOn(global, "fetch");
  });
  afterEach(() => jest.restoreAllMocks());

  test("Уведомляет notebooks после сохранения, не дожидаясь ответа", async () => {
    let persisted!: () => void;
    query.mockReturnValueOnce(new Promise<void>(resolve => { persisted = resolve; }));
    notify.mockReturnValue(new Promise(() => {}));
    const saving = store(`notebook-page:${notebookId}`);
    expect(notify).not.toHaveBeenCalled();
    persisted();
    await saving;
    expect(query).toHaveBeenCalledWith(
      expect.stringContaining("INSERT INTO collab.page_change_event"),
      [`notebook-page:${notebookId}`, Buffer.from([0, 0]), [], notebookId, "editor"],
    );
    expect(notify).not.toHaveBeenCalled();
    query.mockResolvedValueOnce({ rows: [event] });
    notify.mockResolvedValue(new Response(null, { status: 204 }));
    await dispatchPageChanges();
    expect(notify).toHaveBeenCalledWith(
      expect.objectContaining({ pathname: `/internal/notebook-pages/${notebookId}/change-events` }),
      expect.objectContaining({
        method: "POST",
        headers: expect.objectContaining({ authorization: `Bearer ${process.env.COLLAB_INTERNAL_TOKEN}` }),
        body: JSON.stringify({ sequence: event.sequence, persistedAt: event.persisted_at, userId: "editor" }),
      }),
    );
    expect(query).toHaveBeenLastCalledWith(expect.stringContaining("DELETE FROM"), [event.sequence, 1]);
  });

  test("Не уведомляет notebooks для доски и при неудачном store", async () => {
    notify.mockResolvedValue(new Response(null, { status: 204 }));
    await store(crypto.randomUUID());
    expect(query.mock.calls[0][0]).not.toContain("page_change_event");
    query.mockRejectedValueOnce(new Error("Persistence failed"));
    await expect(store(`notebook-page:${notebookId}`)).rejects.toThrow("Persistence failed");
    expect(notify).not.toHaveBeenCalled();
  });

  test("Логирует сбой уведомления и оставляет store успешным", async () => {
    const log = jest.spyOn(console, "warn").mockImplementation(() => {});
    notify.mockRejectedValue(new Error("Offline"));
    await expect(store(`notebook-page:${notebookId}`)).resolves.toBeUndefined();
    query.mockResolvedValueOnce({ rows: [event] });
    await dispatchPageChanges();
    expect(query).toHaveBeenLastCalledWith(expect.stringContaining("UPDATE collab.page_change_event"), [event.sequence, 1]);
    expect(log).toHaveBeenCalledWith(expect.stringContaining("Offline"));
  });
});
