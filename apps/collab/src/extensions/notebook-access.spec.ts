import {
  OutgoingMessage,
  type beforeHandleMessagePayload,
  type Connection,
  type connectedPayload,
} from "@hocuspocus/server";
import { Doc, encodeStateAsUpdate, encodeStateVector, XmlText } from "yjs";

import {
  authorizeNotebookMessage,
  monitorNotebookAccess,
} from "./notebook-access";

test("Закрывает комнату при первом плановом опросе после записи и очищает таймер", async () => {
  jest.useFakeTimers();
  const fetchRole = jest.spyOn(global, "fetch").mockResolvedValue({
    ok: true,
    json: async () => ({ accessRole: "NONE" }),
  } as Response);
  fetchRole.mockResolvedValueOnce({
    ok: true,
    json: async () => ({ accessRole: "EDITOR" }),
  } as Response);
  const documentName = `notebook-page:${crypto.randomUUID()}`;
  const context = { accessRole: "EDITOR" as const, userId: "editor" };
  let closeListener = () => {};
  const close = jest.fn(() => closeListener());
  const webSocketClose = jest.fn();
  const connection = {
    close,
    webSocket: { close: webSocketClose },
    onClose: (listener: () => void) => {
      closeListener = listener;
    },
    document: { hasConnection: () => true },
    readOnly: false,
  } as unknown as Connection;

  try {
    await monitorNotebookAccess({
      connection,
      documentName,
      context,
    } as connectedPayload);

    await jest.advanceTimersByTimeAsync(1_000);
    await authorizeNotebookMessage({
      connection,
      document: connection.document,
      documentName,
      context,
      update: new OutgoingMessage(documentName)
        .createSyncMessage()
        .writeUpdate(new Uint8Array([0, 0]))
        .toUint8Array(),
    } as beforeHandleMessagePayload);
    expect(webSocketClose).not.toHaveBeenCalled();

    await jest.advanceTimersByTimeAsync(9_000);
    expect(close).not.toHaveBeenCalled();
    expect(webSocketClose).toHaveBeenCalledWith(4403, expect.any(String));
    expect(webSocketClose).toHaveBeenCalledTimes(1);
    await jest.advanceTimersByTimeAsync(20_000);
    expect(fetchRole).toHaveBeenCalledTimes(2);
  } finally {
    closeListener();
    fetchRole.mockRestore();
    jest.useRealTimers();
  }
});

test("Проверяет действующие права на запись и принимает последовательные гостевые правки", async () => {
  const fetchRole = jest.spyOn(global, "fetch").mockResolvedValue({
    ok: true,
    json: async () => ({ accessRole: "EDITOR" }),
  } as Response);
  const document = Object.assign(new Doc(), { hasConnection: () => true });
  const draft = new Doc();
  const documentName = `notebook-page:${crypto.randomUUID()}`;
  let closeListener = () => {};
  const connection = {
    close: jest.fn(() => closeListener()),
    webSocket: { close: jest.fn() },
    onClose: (listener: () => void) => {
      closeListener = listener;
    },
    document,
    readOnly: false,
  };

  const send = (update: Uint8Array) =>
    authorizeNotebookMessage({
      connection,
      document,
      documentName,
      context: { accessRole: "EDITOR" },
      update: new OutgoingMessage(documentName)
        .createSyncMessage()
        .writeUpdate(update)
        .toUint8Array(),
    } as unknown as beforeHandleMessagePayload);

  try {
    const text = new XmlText("Draft");
    draft.getXmlFragment("content").push([text]);
    const initial = encodeStateAsUpdate(draft);
    const beforeEdit = encodeStateVector(draft);
    text.insert(5, " two");
    const edited = encodeStateAsUpdate(draft, beforeEdit);
    await Promise.all([send(initial), send(edited)]);
    expect(document.getXmlFragment("content").toString()).toBe("Draft two");

    fetchRole.mockResolvedValueOnce({
      ok: true,
      json: async () => ({ accessRole: "NONE" }),
    } as Response);
    const beforeDelete = encodeStateVector(draft);
    text.delete(0, 5);
    await expect(
      send(encodeStateAsUpdate(draft, beforeDelete)),
    ).rejects.toThrow("Notebook access changed");
    expect(document.getXmlFragment("content").toString()).toBe("Draft two");
    expect(connection.close).not.toHaveBeenCalled();
    expect(connection.webSocket.close).toHaveBeenCalledTimes(1);
    expect(connection.webSocket.close).toHaveBeenCalledWith(
      4403,
      expect.any(String),
    );
  } finally {
    closeListener();
    document.destroy();
    draft.destroy();
    fetchRole.mockRestore();
  }
});
