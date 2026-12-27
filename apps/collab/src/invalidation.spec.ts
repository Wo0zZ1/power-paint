jest.mock("@power-paint/events", () => ({
  consumeGroup: jest.fn(() => ({
    ready: Promise.resolve(),
    close: jest.fn(),
  })),
  readBroadcast: jest.fn(() => ({
    ready: Promise.resolve(),
    close: jest.fn(),
  })),
  createPublisher: jest.fn(() => ({
    publish: jest.fn(),
    close: jest.fn().mockResolvedValue(undefined),
  })),
}));
jest.mock("./hocuspocus", () => ({
  hocuspocus: { hocuspocus: { documents: new Map() } },
}));

import { readBroadcast } from "@power-paint/events";

import {
  startInvalidationListener,
  stopInvalidationListener,
} from "./invalidation";
import { hocuspocus } from "./hocuspocus";

type Room = {
  connections: Map<
    number,
    { connection: { close: jest.Mock; webSocket: { close: jest.Mock } } }
  >;
};
const documents = (
  hocuspocus.hocuspocus as unknown as { documents: Map<string, Room> }
).documents;
const protocolClose = jest.fn();

const room = (transportClose: jest.Mock): Room => ({
  connections: new Map([
    [
      1,
      {
        connection: {
          close: protocolClose,
          webSocket: { close: transportClose },
        },
      },
    ],
  ]),
});

describe("Invalidation listener", () => {
  afterEach(async () => {
    await stopInvalidationListener();
    documents.clear();
    jest.clearAllMocks();
  });

  test("Закрывает WebSocket выбранных страниц на каждой реплике с кодом 4403", async () => {
    startInvalidationListener();
    const reader = jest
      .mocked(readBroadcast)
      .mock.calls.map(([options]) => options)
      .find((option) => option.stream === "notebook.page_access_changed");
    const id = crypto.randomUUID();
    const transportClose = jest.fn();
    const otherTransportClose = jest.fn();
    documents.set("notebook-page:" + id, room(transportClose));
    documents.set(crypto.randomUUID(), room(otherTransportClose));

    expect(reader).toBeDefined();
    if (!reader) return;
    await reader.handler({ pageIds: [id] });

    expect(transportClose).toHaveBeenCalledWith(4403, expect.any(String));
    expect(transportClose).toHaveBeenCalledTimes(1);
    expect(otherTransportClose).not.toHaveBeenCalled();
    expect(protocolClose).not.toHaveBeenCalled();
  });
});
