import { createDraw, createRect } from "../types";

import {
  createVisibleIdsSelector,
  getVisibleElementIds,
} from "./viewportCulling";

const viewport = { x: 0, y: 0, scale: 1 };
const size = { width: 200, height: 100 };

test("оставляет частично видимый повёрнутый объект и отсекает дальние", () => {
  const rotated = createRect({
    x: 100,
    y: 20,
    width: 40,
    height: 20,
    rotation: 90,
  });
  const distant = createRect({ x: 2000, y: 20 });

  const visible = getVisibleElementIds(
    [rotated, distant],
    viewport,
    size.width,
    55,
  );

  expect(visible.has(rotated.id)).toBe(true);
  expect(visible.has(distant.id)).toBe(false);
});

test("учитывает отрицательные локальные точки и перенос viewport", () => {
  const draw = createDraw({
    x: 20,
    y: 20,
    points: [0, 0, -80, 0],
  });

  expect(
    getVisibleElementIds([draw], viewport, size.width, size.height).has(
      draw.id,
    ),
  ).toBe(true);
  expect(
    getVisibleElementIds(
      [draw],
      { x: 500, y: 0, scale: 1 },
      size.width,
      size.height,
    ).has(draw.id),
  ).toBe(false);
  expect(
    getVisibleElementIds(
      [draw],
      { x: 100, y: 0, scale: 2 },
      size.width,
      size.height,
    ).has(draw.id),
  ).toBe(true);
});

test("сохраняет ссылку на список видимых объектов между неизменными состояниями", () => {
  const visible = createRect({ x: 10, y: 10, width: 20, height: 20 });
  const distant = createRect({ x: 2000, y: 10, width: 20, height: 20 });
  const selector = createVisibleIdsSelector(size.width, size.height);
  const state = {
    elements: new Map([
      [visible.id, visible],
      [distant.id, distant],
    ]),
    orderedIds: [visible.id, distant.id],
    viewport,
  };

  const first = selector(state);
  expect(first).toEqual([visible.id]);
  expect(selector({ ...state })).toBe(first);
  expect(
    selector({
      ...state,
      elements: new Map(state.elements),
      viewport: { ...viewport },
    }),
  ).toBe(first);

  const moved = { ...distant, x: 50 };
  const next = selector({
    ...state,
    elements: new Map(state.elements).set(distant.id, moved),
  });
  expect(next).toEqual([visible.id, distant.id]);
  expect(next).not.toBe(first);
});
