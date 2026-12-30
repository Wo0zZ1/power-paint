import { applyUpdate, Doc, encodeStateAsUpdate, UndoManager } from "yjs";

import { createDraw, createRect, type ElementType } from "../types";

import { createElementSync } from "./elementSync";

beforeEach(() => {
  jest.useFakeTimers();
});
afterEach(() => {
  jest.useRealTimers();
});

function setup() {
  const doc = new Doc();
  const elements = doc.getMap<ElementType>("elements");
  const a = createRect();
  const b = createDraw();
  elements.set(a.id, a);
  elements.set(b.id, b);
  const publish = jest.fn();
  const sync = createElementSync(elements, publish);
  const update = jest.fn();
  doc.on("update", update);
  return { elements, a, b, publish, sync, update };
}

test("вторая доска получает весь штрих при меньшем объёме изменений Yjs", () => {
  const { sync, b, elements } = setup();
  const source = elements.doc!;
  const peer = new Doc();
  const baseline = new Doc();
  const initial = encodeStateAsUpdate(source);
  applyUpdate(peer, initial);
  applyUpdate(baseline, initial);
  const previous = baseline.getMap<ElementType>("elements");
  let before = 0;
  let after = 0;
  baseline.on("update", (update: Uint8Array) => {
    before += update.byteLength;
  });
  source.on("update", (update: Uint8Array) => {
    after += update.byteLength;
    applyUpdate(peer, update);
  });
  const points: number[] = [];
  for (let i = 0; i < 144; i++) {
    points.push(i / 3, i / 5);
    previous.set(b.id, { ...b, points: [...points] });
    sync.stage(b.id, { points: [...points] });
    jest.advanceTimersByTime(7);
  }
  sync.flush();
  expect(peer.getMap("elements").get(b.id)).toEqual(previous.get(b.id));
  expect(after).toBeLessThan(before / 4);
  sync.destroy();
});

test.each([60, 144, 240])(
  "при %i Гц локально виден каждый кадр, в Yjs за секунду уходит до 20 пакетов",
  (hz) => {
    const { sync, a, b, update, elements, publish } = setup();
    const changed = jest.fn();
    sync.subscribe(a.id, changed);
    const points: number[] = [];
    for (let i = 1; i <= hz; i++) {
      points.push(i, i);
      sync.stage(a.id, { x: i });
      sync.stage(b.id, { points: [...points] });
      expect(sync.get(a.id)?.x).toBe(i);
      jest.advanceTimersByTime(
        Math.floor((1000 * i) / hz) - Math.floor((1000 * (i - 1)) / hz),
      );
    }
    expect(changed).toHaveBeenCalledTimes(hz);
    expect(update.mock.calls.length).toBeGreaterThan(15);
    expect(update.mock.calls.length).toBeLessThanOrEqual(20);
    expect(publish.mock.calls.at(-1)?.[0].orderedIds).toBe(
      publish.mock.calls[0][0].orderedIds,
    );
    sync.flush();
    expect(elements.get(b.id)).toMatchObject({ points });
    expect(elements.get(a.id)?.x).toBe(hz);
    sync.destroy();
  },
);

test("чужое удаление отменяет отложенную запись, смена цвета сохраняется при переносе", () => {
  const { sync, a, b, elements } = setup();
  const notify = jest.fn();
  const stop = sync.subscribe(b.id, notify);
  sync.stage(a.id, { x: 42 });
  expect(notify).not.toHaveBeenCalled();
  stop();
  sync.stage(b.id, { x: 30 });
  elements.delete(b.id);
  elements.set(a.id, { ...a, strokeColor: "red" });
  sync.flush();
  expect(elements.has(b.id)).toBe(false);
  expect(elements.get(a.id)).toMatchObject({ strokeColor: "red", x: 42 });
  expect(notify).not.toHaveBeenCalled();
  sync.destroy();
});

test("финал штриха замещает черновик, отмена не воскрешает его по таймеру", () => {
  const { sync, b, elements, update } = setup();
  const undo = new UndoManager(elements);
  sync.stage(b.id, { points: [0, 0, 1, 1] });
  sync.stage(b.id, { x: 1, points: [0, 0, 2, 2] });
  sync.flush();
  expect(elements.get(b.id)?.x).toBe(1);
  undo.undo();
  jest.runOnlyPendingTimers();
  expect(elements.get(b.id)).toEqual(b);
  expect(update).toHaveBeenCalledTimes(2);
  sync.destroy();
  undo.destroy();
});

test("закрытие доски фиксирует остаток и снимает подписки и таймер", () => {
  const { sync, a, b, elements, update, publish } = setup();
  sync.stage(a.id, { x: 15 });
  elements.set(b.id, { ...b, zIndex: -1 });
  expect(publish.mock.calls.at(-1)?.[0].orderedIds).toEqual([b.id, a.id]);
  sync.destroy();
  expect(elements.get(a.id)?.x).toBe(15);
  expect(jest.getTimerCount()).toBe(0);
  publish.mockClear();
  elements.delete(a.id);
  expect(publish).not.toHaveBeenCalled();
  expect(update).toHaveBeenCalledTimes(3);
});
