jest.mock("../extensions/database", () => ({ fetchDocumentState: jest.fn() }));
jest.mock("../pool", () => ({ getPool: jest.fn() }));
jest.mock("@power-paint/events", () => ({
  createPublisher: jest.fn(() => ({
    publish: jest.fn(),
    close: jest.fn().mockResolvedValue(undefined),
  })),
}));

import type { IncomingMessage, ServerResponse } from "node:http";

import type { Hocuspocus } from "@hocuspocus/server";
import { createPublisher } from "@power-paint/events";
import * as Y from "yjs";

import { fetchDocumentState } from "../extensions/database";
import { getPool } from "../pool";

import { handleDocumentRequest } from "./state";

const fetchStateMock = fetchDocumentState as jest.MockedFunction<
  typeof fetchDocumentState
>;

const createResponse = () => ({
  writeHead: jest.fn().mockReturnThis(),
  end: jest.fn().mockReturnThis(),
});

const request = (name: string) =>
  ({
    method: "GET",
    url: `/internal/documents/${encodeURIComponent(name)}`,
    headers: { authorization: `Bearer ${process.env.COLLAB_INTERNAL_TOKEN}` },
  }) as IncomingMessage;

describe("Document state API", () => {
  test.each(["", "notebook-page:"])(
    "после очистки корзины запрашивает проверку существования документа %s",
    async (prefix) => {
      const name = prefix + crypto.randomUUID();
      const query = jest.fn().mockResolvedValue({ rowCount: 1 });
      (getPool as jest.Mock).mockReturnValue({ query });
      const req = request(name);
      req.method = "POST";
      req.url += "/recheck";
      const response = createResponse();
      await handleDocumentRequest({
        request: req,
        response,
        instance: { documents: new Map() },
      } as never);
      expect(response.writeHead).toHaveBeenCalledWith(204);
      expect(query).toHaveBeenCalledWith(
        expect.stringMatching(/UPDATE .* SET copy_check_at = NOW\(\)/),
        [name],
      );
      query.mockClear();
      req.headers.authorization = "Bearer invalid";
      await handleDocumentRequest({ request: req, response } as never);
      expect(response.writeHead).toHaveBeenLastCalledWith(401);
      expect(query).not.toHaveBeenCalled();
    },
  );
  test("Смена доступа закрывает WebSocket только выбранных страниц с кодом 4403", async () => {
    const id = crypto.randomUUID();
    const transportClose = jest.fn(),
      otherTransportClose = jest.fn(),
      protocolClose = jest.fn();
    const response = createResponse();
    const room = (close: jest.Mock) => ({
      connections: new Map([
        [1, { connection: { close: protocolClose, webSocket: { close } } }],
      ]),
    });
    const documents = new Map([
      ["notebook-page:" + id, room(transportClose)],
      [id, room(otherTransportClose)],
    ]);
    await handleDocumentRequest({
      request: {
        ...request("invalidate-pages"),
        method: "POST",
        headers: { ...request("").headers, "x-page-ids": id },
      } as unknown as IncomingMessage,
      response: response as unknown as ServerResponse,
      instance: { documents } as unknown as Hocuspocus,
    });
    expect(transportClose).toHaveBeenCalledWith(4403, expect.any(String));
    expect(transportClose).toHaveBeenCalledTimes(1);
    expect(otherTransportClose).not.toHaveBeenCalled();
    expect(protocolClose).not.toHaveBeenCalled();
    expect(response.writeHead).toHaveBeenCalledWith(204);
    expect(documents.size).toBe(2);
  });

  test("Публикует разрыв страниц для остальных реплик Collab", async () => {
    const id = crypto.randomUUID();
    const response = createResponse();
    const documents = new Map([
      [
        "notebook-page:" + id,
        {
          connections: new Map([
            [
              1,
              {
                connection: {
                  close: jest.fn(),
                  webSocket: { close: jest.fn() },
                },
              },
            ],
          ]),
        },
      ],
    ]);

    await handleDocumentRequest({
      request: {
        ...request("invalidate-pages"),
        method: "POST",
        headers: { ...request("").headers, "x-page-ids": id },
      } as unknown as IncomingMessage,
      response: response as unknown as ServerResponse,
      instance: { documents } as unknown as Hocuspocus,
    });

    const results = jest.mocked(createPublisher).mock.results;
    const publisher = results[results.length - 1]?.value;
    expect(publisher?.publish).toHaveBeenCalledWith(
      "notebook.page_access_changed",
      { pageIds: [id] },
    );
  });

  beforeEach(() => fetchStateMock.mockReset());

  test("Требует авторизацию сервиса до чтения документа", async () => {
    const response = createResponse();
    await handleDocumentRequest({
      request: {
        ...request(`notebook-page:${crypto.randomUUID()}`),
        headers: {},
      } as IncomingMessage,
      response: response as unknown as ServerResponse,
      instance: { documents: new Map() } as unknown as Hocuspocus,
    });

    expect(response.writeHead).toHaveBeenCalledWith(401);
    expect(fetchStateMock).not.toHaveBeenCalled();
  });

  test("Возвращает актуальное in-memory состояние до отложенного сохранения", async () => {
    const name = `notebook-page:${crypto.randomUUID()}`;
    const document = new Y.Doc();
    document.getText("content").insert(0, "unsaved");
    const response = createResponse();
    const instance = {
      documents: new Map([[name, document]]),
    } as unknown as Hocuspocus;

    await handleDocumentRequest({
      request: request(name),
      response: response as unknown as ServerResponse,
      instance,
    });

    expect(fetchStateMock).not.toHaveBeenCalled();
    const state = response.end.mock.calls[0][0] as Uint8Array;
    const restored = new Y.Doc();
    Y.applyUpdate(restored, state);
    expect(restored.getText("content").toString()).toBe("unsaved");
  });

  test("Возвращает 404 для отсутствующего документа", async () => {
    fetchStateMock.mockResolvedValue(null);
    const response = createResponse();

    await handleDocumentRequest({
      request: request(`notebook-page:${crypto.randomUUID()}`),
      response: response as unknown as ServerResponse,
      instance: { documents: new Map() } as unknown as Hocuspocus,
    });

    expect(response.writeHead).toHaveBeenCalledWith(404);
  });

  test("Не обрабатывает обычные HTTP запросы collab", async () => {
    const response = createResponse();
    const handled = await handleDocumentRequest({
      request: { method: "GET", url: "/collab" } as IncomingMessage,
      response: response as unknown as ServerResponse,
      instance: { documents: new Map() } as unknown as Hocuspocus,
    });

    expect(handled).toBe(false);
    expect(response.end).not.toHaveBeenCalled();
  });
});
