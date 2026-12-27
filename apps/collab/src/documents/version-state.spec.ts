jest.mock("../extensions/database", () => ({ fetchDocumentState: jest.fn() }));

import { createHash } from "node:crypto";

import { Server } from "@hocuspocus/server";
import type { DirectConnection } from "@hocuspocus/server";
import {
  NOTEBOOK_CHANGED_BLOCK_PREFIX,
  notebookVersionDiffText,
} from "@power-paint/contracts";
import * as Y from "yjs";

import { onDocumentRequest } from "./state";

const setContent = (document: Y.Doc, value: string) => {
  const paragraph = new Y.XmlElement("paragraph");
  const text = new Y.XmlText();
  text.insert(0, value);
  paragraph.insert(0, [text]);
  document.getXmlFragment("content").insert(0, [paragraph]);
};

const serviceAuth = {
  authorization: `Bearer ${process.env.COLLAB_INTERNAL_TOKEN}`,
};

describe("Document version state API", () => {
  let server: Server;
  let url: string;
  let active: DirectConnection;
  let live: Y.Doc;
  let confirmStore = true;
  const name = `notebook-page:${crypto.randomUUID()}`;
  const store = jest.fn();
  const snapshot = new Y.Doc();

  beforeAll(async () => {
    setContent(snapshot, "Old <img src=x onerror=alert(1)>");
    snapshot.getArray("comments").push(["old"]);
    server = new Server({
      port: 0,
      quiet: true,
      onStoreDocument: async ({ document, context }) => {
        store(Y.encodeStateAsUpdate(document));
        if (confirmStore) context?.onVersionRestoreStored?.();
      },
      onRequest: onDocumentRequest,
    });
    await server.listen();
    url = `http://127.0.0.1:${server.address.port}/internal/documents/${encodeURIComponent(name)}`;
    active = await server.hocuspocus.openDirectConnection(name);
    await active.transact((document) => {
      live = document;
      setContent(document, "Current");
      document.getArray("comments").push(["new"]);
      document.getMap("preferences").set("zoom", 2);
    });
  });

  afterAll(async () => {
    await active?.disconnect();
    await server?.destroy();
    snapshot.destroy();
  });

  const post = (
    action: string,
    state: Uint8Array,
    expected?: Uint8Array,
    recoveryId?: string,
  ) =>
    fetch(`${url}/${action}`, {
      method: "POST",
      headers: {
        ...serviceAuth,
        "content-type": "application/octet-stream",
        ...(expected && {
          "x-expected-state-sha256": createHash("sha256")
            .update(expected)
            .digest("hex"),
        }),
        ...(recoveryId && { "x-content-recovery-id": recoveryId }),
      },
      body: Uint8Array.from(state),
    });

  test("Возвращает live state через HTTP до очередного persistence store", async () => {
    live.getMap("preferences").set("zoom", 3);
    const response = await fetch(url, { headers: serviceAuth });
    const restored = new Y.Doc();
    Y.applyUpdate(restored, new Uint8Array(await response.arrayBuffer()));
    expect(response.status).toBe(200);
    expect(restored.getMap("preferences").get("zoom")).toBe(3);
    restored.destroy();
  });

  test("Возвращает preview только как plain text", async () => {
    const response = await post("preview", Y.encodeStateAsUpdate(snapshot));
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toMatch(/application\/json/);
    const preview = await response.json();
    expect(preview.text).toBe("Old <img src=x onerror=alert(1)>");
    const isolated = new Y.Doc();
    try {
      Y.applyUpdate(isolated, Buffer.from(preview.content, "base64"));
      expect(isolated.getXmlFragment("content").toString()).toBe(
        snapshot.getXmlFragment("content").toString(),
      );
      expect(isolated.getArray("comments").length).toBe(0);
    } finally {
      isolated.destroy();
    }
  });

  test("Различает версии формулы без раскрытия её разметки в diff", async () => {
    const original = new Y.Doc();
    const formula = new Y.XmlElement("blockMath");
    formula.setAttribute("latex", "x^2");
    original.getXmlFragment("content").push([formula]);
    try {
      const response = await post("preview", Y.encodeStateAsUpdate(original));
      const { diffText } = await response.json();
      expect(diffText).toContain(NOTEBOOK_CHANGED_BLOCK_PREFIX);
      expect(diffText).not.toContain("x^2");
      expect(diffText).toBe(await notebookVersionDiffText([formula]));
      formula.setAttribute("latex", "x^3");
      expect(diffText).not.toBe(await notebookVersionDiffText([formula]));
    } finally {
      original.destroy();
    }
  });

  test("Заменяет content активной комнаты, рассылает обновление и сохраняет другие roots", async () => {
    store.mockClear();
    const current = Y.encodeStateAsUpdate(live);
    const replica = new Y.Doc();
    Y.applyUpdate(replica, current);
    const receive = (update: Uint8Array) => Y.applyUpdate(replica, update);
    live.on("update", receive);

    const response = await post(
      "restore",
      Y.encodeStateAsUpdate(snapshot),
      current,
    );
    const persisted = new Y.Doc();
    expect(response.status).toBe(200);
    expect(store).toHaveBeenCalled();
    Y.applyUpdate(persisted, store.mock.lastCall![0]);
    for (const document of [live, replica, persisted]) {
      expect(document.getXmlFragment("content").toString()).toBe(
        snapshot.getXmlFragment("content").toString(),
      );
      expect(document.getArray("comments").toArray()).toEqual(["new"]);
      expect(document.getMap("preferences").get("zoom")).toBe(3);
    }
    live.off("update", receive);
    replica.destroy();
    persisted.destroy();
  });

  test("Даёт 409, если после чтения резервного state появились правки", async () => {
    const expected = Y.encodeStateAsUpdate(live);
    setContent(live, "New edit");
    const response = await post(
      "restore",
      Y.encodeStateAsUpdate(snapshot),
      expected,
    );

    expect(response.status).toBe(409);
    expect(live.getXmlFragment("content").toString()).toContain("New edit");
  });

  test("Отклоняет повреждённый Yjs update", async () => {
    expect((await post("preview", new Uint8Array([255]))).status).toBe(400);
  });

  test("Повтор восстановления копии сохраняет более свежие правки", async () => {
    const expected = Y.encodeStateAsUpdate(live);
    const recoveryId = crypto.randomUUID();
    const state = Y.encodeStateAsUpdate(snapshot);
    expect((await post("restore", state, expected, recoveryId)).status).toBe(
      200,
    );
    setContent(live, "Edit after recovery");
    expect((await post("restore", state, expected, recoveryId)).status).toBe(
      200,
    );
    expect(live.getXmlFragment("content").toString()).toContain(
      "Edit after recovery",
    );
  });

  test("Не подтверждает restore, если persistence hooks пропустили запись", async () => {
    confirmStore = false;
    const log = jest.spyOn(console, "error").mockImplementation(() => {});
    try {
      const response = await post(
        "restore",
        Y.encodeStateAsUpdate(snapshot),
        Y.encodeStateAsUpdate(live),
      );
      expect(response.status).toBe(500);
    } finally {
      confirmStore = true;
      log.mockRestore();
    }
  });
});
