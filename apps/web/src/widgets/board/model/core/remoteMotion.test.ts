import { applyUpdate, Doc, encodeStateAsUpdate } from "yjs";

import { createRect, type ElementType } from "../types";

import { createElementSync } from "./elementSync";

const createScheduler = () => {
  let now = 0;
  let callback: FrameRequestCallback | undefined;
  let handle = 0;
  let requested = 0;

  return {
    options: {
      now: () => now,
      requestFrame: (next: FrameRequestCallback) => {
        callback = next;
        requested++;
        return ++handle;
      },
      cancelFrame: () => {
        callback = undefined;
      },
    },
    step(milliseconds: number) {
      now += milliseconds;
      const current = callback;
      callback = undefined;
      current?.(now);
    },
    hasFrame: () => callback !== undefined,
    requests: () => requested,
  };
};

function setup() {
  const source = new Doc();
  const sourceElements = source.getMap<ElementType>("elements");
  const rect = createRect();
  sourceElements.set(rect.id, rect);

  const peer = new Doc();
  applyUpdate(peer, encodeStateAsUpdate(source));
  const scheduler = createScheduler();
  const sync = createElementSync(
    peer.getMap<ElementType>("elements"),
    jest.fn(),
    scheduler.options,
  );
  source.on("update", (update: Uint8Array) => applyUpdate(peer, update));

  return { source, sourceElements, peer, sync, scheduler, rect };
}

test("удалённое движение идёт покадрово между сетевыми снимками", () => {
  const { source, sourceElements, peer, sync, scheduler, rect } = setup();

  sourceElements.set(rect.id, { ...rect, x: 100 });
  expect(sync.get(rect.id)).toMatchObject({ x: 0 });
  scheduler.step(25);
  expect(sync.get(rect.id)).toMatchObject({ x: 50 });
  scheduler.step(25);
  expect(sync.get(rect.id)).toMatchObject({ x: 100 });
  expect(scheduler.hasFrame()).toBe(false);

  sync.destroy();
  source.destroy();
  peer.destroy();
});

test("смена оформления и локальный жест не задерживаются интерполяцией", () => {
  const { source, sourceElements, peer, sync, scheduler, rect } = setup();

  sourceElements.set(rect.id, { ...rect, x: 100, strokeColor: "red" });
  expect(sync.get(rect.id)).toMatchObject({ x: 100, strokeColor: "red" });
  expect(scheduler.hasFrame()).toBe(false);

  const styled = sourceElements.get(rect.id)!;
  sourceElements.set(rect.id, { ...styled, x: 200 });
  expect(sync.get(rect.id)).toMatchObject({ x: 100 });
  sync.stage(rect.id, { x: 20 });
  expect(sync.get(rect.id)).toMatchObject({ x: 20 });
  scheduler.step(100);
  expect(sync.get(rect.id)).toMatchObject({ x: 20 });

  sync.destroy();
  source.destroy();
  peer.destroy();
});

test("поворот между 350 и 10 градусами идёт по короткой дуге", () => {
  const { source, sourceElements, peer, sync, scheduler, rect } = setup();
  const rotated = { ...rect, rotation: 350 };
  sourceElements.set(rect.id, rotated);
  scheduler.step(50);

  sourceElements.set(rect.id, { ...rotated, rotation: 10 });
  scheduler.step(25);
  const current = sync.get(rect.id);
  expect((current?.rotation ?? 0) % 360).toBe(0);
  scheduler.step(25);
  expect(sync.get(rect.id)?.rotation).toBe(10);

  sync.destroy();
  source.destroy();
  peer.destroy();
});

test("несколько удалённых объектов делят один запланированный кадр", () => {
  const { source, sourceElements, peer, sync, scheduler, rect } = setup();
  const second = createRect({ x: 10 });
  sourceElements.set(second.id, second);
  scheduler.step(50);

  source.transact(() => {
    sourceElements.set(rect.id, { ...rect, x: 100 });
    sourceElements.set(second.id, { ...second, x: 110 });
  });

  expect(scheduler.requests()).toBe(1);
  scheduler.step(25);
  expect(sync.get(rect.id)).toMatchObject({ x: 50 });
  expect(sync.get(second.id)).toMatchObject({ x: 60 });

  sync.destroy();
  expect(scheduler.hasFrame()).toBe(false);
  source.destroy();
  peer.destroy();
});
