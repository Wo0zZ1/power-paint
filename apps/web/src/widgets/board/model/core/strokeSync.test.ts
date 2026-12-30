import {
  applyUpdate,
  Doc,
  encodeStateAsUpdate,
  UndoManager,
  type Array as YArray,
} from "yjs";

import { createDraw, type ElementType } from "../types";

import { createElementSync } from "./elementSync";

beforeEach(() => {
  jest.useFakeTimers();
});

afterEach(() => {
  jest.useRealTimers();
});

const getPoints = (element: ElementType | undefined) =>
  element?.type === "draw" ? element.points : undefined;

test("смена цвета до отправки сохраняет все локальные точки штриха", () => {
  const doc = new Doc();
  const elements = doc.getMap<ElementType>("elements");
  const sync = createElementSync(elements, jest.fn());
  const draw = createDraw({ points: [0, 0] });
  elements.set(draw.id, draw);
  sync.beginStroke(draw.id);
  sync.appendStroke(draw.id, [4, 5]);
  const peer = new Doc();
  applyUpdate(peer, encodeStateAsUpdate(doc));
  peer
    .getMap("elements")
    .set(draw.id, { ...elements.get(draw.id), strokeColor: "red" });
  applyUpdate(doc, encodeStateAsUpdate(peer));
  expect(sync.get(draw.id)).toMatchObject({
    points: [0, 0, 4, 5],
    strokeColor: "red",
  });
  sync.appendStroke(draw.id, [8, 9]);
  sync.flush();
  expect(sync.get(draw.id)).toMatchObject({
    points: [0, 0, 4, 5, 8, 9],
    strokeColor: "red",
  });
  sync.destroy();
  doc.destroy();
  peer.destroy();
});

test("завершённый штрих виден старому клиенту, отмена и повтор не теряют координаты", () => {
  const doc = new Doc();
  const elements = doc.getMap<ElementType>("elements");
  const lists = doc.getMap<YArray<number>>("elementPoints");
  const sync = createElementSync(elements, jest.fn());
  const undo = new UndoManager([elements, lists]);
  const draw = createDraw({ points: [0, 0] });
  elements.set(draw.id, draw);
  sync.beginStroke(draw.id);
  sync.appendStroke(draw.id, [4, 5]);
  sync.flush();
  const peer = new Doc();
  const peerSync = createElementSync(
    peer.getMap<ElementType>("elements"),
    jest.fn(),
  );
  applyUpdate(peer, encodeStateAsUpdate(doc));
  const updates = jest.fn((update: Uint8Array) => applyUpdate(peer, update));
  doc.on("update", updates);
  sync.appendStroke(draw.id, [8, 9]);
  sync.finishStroke(draw.id);
  jest.advanceTimersByTime(60);
  expect(updates).toHaveBeenCalledTimes(1);
  const points = [0, 0, 4, 5, 8, 9];
  expect(lists.get(draw.id)?.toArray()).toEqual(points);
  expect(getPoints(peer.getMap<ElementType>("elements").get(draw.id))).toEqual(
    points,
  );
  expect(getPoints(peerSync.get(draw.id))).toEqual(points);
  expect(getPoints(sync.get(draw.id))).toEqual(points);
  undo.undo();
  expect(peerSync.get(draw.id)).toBeUndefined();
  undo.redo();
  expect(getPoints(peerSync.get(draw.id))).toEqual(points);
  undo.destroy();
  sync.destroy();
  peerSync.destroy();
  doc.destroy();
  peer.destroy();
});

test("одновременная смена цвета на втором клиенте и завершение линии не стирают штрих", () => {
  const source = new Doc();
  const peer = new Doc();
  source.clientID = 10;
  peer.clientID = 20;
  const elements = source.getMap<ElementType>("elements");
  const sync = createElementSync(elements, jest.fn());
  const draw = createDraw({ points: [0, 0] });
  source.transact(() => {
    elements.set(draw.id, draw);
    sync.beginStroke(draw.id);
  });
  sync.appendStroke(draw.id, [2, 3]);
  sync.flush();
  applyUpdate(peer, encodeStateAsUpdate(source));
  const other = peer.getMap<ElementType>("elements");
  const peerSync = createElementSync(other, jest.fn());
  other.set(draw.id, { ...other.get(draw.id)!, strokeColor: "blue" });
  sync.appendStroke(draw.id, [4, 5]);
  sync.finishStroke(draw.id);
  applyUpdate(peer, encodeStateAsUpdate(source));
  applyUpdate(source, encodeStateAsUpdate(peer));
  const reopened = new Doc();
  applyUpdate(reopened, encodeStateAsUpdate(peer));
  const restored = createElementSync(
    reopened.getMap<ElementType>("elements"),
    jest.fn(),
  );
  for (const client of [sync, peerSync, restored])
    expect(getPoints(client.get(draw.id))).toEqual([0, 0, 2, 3, 4, 5]);
  sync.destroy();
  peerSync.destroy();
  restored.destroy();
  source.destroy();
  peer.destroy();
  reopened.destroy();
});

test("удаление завершённой линии и отмена одним шагом сохраняют её на двух клиентах", () => {
  const doc = new Doc();
  const peer = new Doc();
  const elements = doc.getMap<ElementType>("elements");
  const lists = doc.getMap<YArray<number>>("elementPoints");
  const sync = createElementSync(elements, jest.fn());
  const draw = createDraw({ points: [0, 0] });
  elements.set(draw.id, draw);
  sync.beginStroke(draw.id);
  sync.appendStroke(draw.id, [2, 3]);
  sync.finishStroke(draw.id);
  const remote = createElementSync(
    peer.getMap<ElementType>("elements"),
    jest.fn(),
  );
  applyUpdate(peer, encodeStateAsUpdate(doc));
  const undo = new UndoManager([elements, lists]);
  const send = jest.fn((update: Uint8Array) => applyUpdate(peer, update));
  doc.on("update", send);
  sync.remove(draw.id);
  expect(send).toHaveBeenCalledTimes(1);
  expect(remote.get(draw.id)).toBeUndefined();
  undo.undo();
  expect(getPoints(remote.get(draw.id))).toEqual([0, 0, 2, 3]);
  undo.destroy();
  sync.destroy();
  remote.destroy();
  doc.destroy();
  peer.destroy();
});

test("закрытие доски завершает только собственный штрих", () => {
  const doc = new Doc();
  const elements = doc.getMap<ElementType>("elements");
  const sync = createElementSync(elements, jest.fn());
  const draw = createDraw({ points: [0, 0] });
  elements.set(draw.id, draw);
  sync.beginStroke(draw.id);
  sync.appendStroke(draw.id, [4, 5]);
  sync.flush();
  const peer = new Doc();
  applyUpdate(peer, encodeStateAsUpdate(doc));
  const reader = createElementSync(
    peer.getMap<ElementType>("elements"),
    jest.fn(),
  );
  const write = jest.fn();
  peer.on("update", write);
  reader.destroy();
  expect(write).not.toHaveBeenCalled();
  sync.appendStroke(draw.id, [6, 8]);
  sync.destroy();
  expect(getPoints(elements.get(draw.id))).toEqual([0, 0, 4, 5, 6, 8]);
  expect(jest.getTimerCount()).toBe(0);
  peer.destroy();
  doc.destroy();
});

test("длинный штрих с полной финальной записью передаёт меньше четверти прежнего объёма", () => {
  const source = new Doc();
  const elements = source.getMap<ElementType>("elements");
  const draw = createDraw({ points: [0, 0] });
  elements.set(draw.id, draw);

  const peer = new Doc();
  const peerSync = createElementSync(
    peer.getMap<ElementType>("elements"),
    jest.fn(),
  );
  applyUpdate(peer, encodeStateAsUpdate(source));

  const sync = createElementSync(elements, jest.fn());
  const baseline = new Doc();
  applyUpdate(baseline, encodeStateAsUpdate(source));
  const previous = baseline.getMap<ElementType>("elements");
  let before = 0;
  let after = 0;
  baseline.on("update", (update: Uint8Array) => {
    before += update.byteLength;
  });
  source.on("update", (update: Uint8Array) => {
    after += update.byteLength;
    applyUpdate(peer, update);
    expect(peerSync.get(draw.id)).toMatchObject({
      points: getPoints(sync.get(draw.id)),
    });
  });

  sync.beginStroke(draw.id);
  const points = [0, 0];
  for (let i = 1; i <= 144; i++) {
    const point = [i / 3, i / 5];
    points.push(...point);
    previous.set(draw.id, { ...draw, points: [...points] });
    sync.appendStroke(draw.id, point);
    jest.advanceTimersByTime(7);
  }
  sync.flush();
  const finalUpdates = after;
  sync.flush();

  expect(after).toBe(finalUpdates);
  expect(peerSync.get(draw.id)).toMatchObject({ points });
  expect(getPoints(elements.get(draw.id))).toEqual([]);
  sync.finishStroke(draw.id);
  expect(getPoints(elements.get(draw.id))).toEqual(points);
  expect(after).toBeLessThan(before / 4);

  sync.destroy();
  peerSync.destroy();
  source.destroy();
  peer.destroy();
  baseline.destroy();
});

test("отмена и повтор восстанавливают потоковый штрих целиком", () => {
  const doc = new Doc();
  const elements = doc.getMap<ElementType>("elements");
  const pointLists = doc.getMap<YArray<number>>("elementPoints");
  const sync = createElementSync(elements, jest.fn());
  const undo = new UndoManager([elements, pointLists]);
  const draw = createDraw({ points: [0, 0] });

  elements.set(draw.id, draw);
  sync.beginStroke(draw.id);
  sync.appendStroke(draw.id, [4, 5]);
  sync.appendStroke(draw.id, [8, 9]);
  sync.flush();
  undo.stopCapturing();

  undo.undo();
  expect(sync.get(draw.id)).toBeUndefined();
  expect(pointLists.has(draw.id)).toBe(false);

  undo.redo();
  expect(sync.get(draw.id)).toMatchObject({ points: [0, 0, 4, 5, 8, 9] });
  expect(pointLists.get(draw.id)?.toArray()).toEqual([0, 0, 4, 5, 8, 9]);

  undo.destroy();
  sync.destroy();
  doc.destroy();
});

test("удаление на второй доске очищает элемент и его поток на первой", () => {
  const source = new Doc();
  const sourceElements = source.getMap<ElementType>("elements");
  const sourceSync = createElementSync(sourceElements, jest.fn());
  const draw = createDraw({ points: [0, 0] });
  sourceElements.set(draw.id, draw);
  sourceSync.beginStroke(draw.id);
  sourceSync.appendStroke(draw.id, [4, 5]);
  sourceSync.flush();

  const peer = new Doc();
  applyUpdate(peer, encodeStateAsUpdate(source));
  const peerSync = createElementSync(
    peer.getMap<ElementType>("elements"),
    jest.fn(),
  );
  source.on("update", (update: Uint8Array) => applyUpdate(peer, update));
  peer.on("update", (update: Uint8Array) => applyUpdate(source, update));

  peer.getMap("elements").delete(draw.id);

  expect(peerSync.get(draw.id)).toBeUndefined();
  expect(sourceSync.get(draw.id)).toBeUndefined();
  expect(peer.getMap("elementPoints").has(draw.id)).toBe(false);
  expect(source.getMap("elementPoints").has(draw.id)).toBe(false);

  sourceSync.destroy();
  peerSync.destroy();
  source.destroy();
  peer.destroy();
});
