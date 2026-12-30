import { Doc, type Array as YArray } from "yjs";

import { createDraw, createRect, type ElementType } from "../types";

import { createElementSync } from "./elementSync";
import { useBoardStore } from "./useBoardStore";

const zIndexes = (elements: ElementType[]) =>
  Object.fromEntries(elements.map((element) => [element.id, element.zIndex]));

function setup(grouped = false) {
  const doc = new Doc();
  const yElements = doc.getMap<ElementType>("elements");
  const groupId = grouped ? "group" : undefined;
  const a = createRect({ x: 0, zIndex: 0, groupId });
  const b = createRect({ x: 10, zIndex: 1, groupId });
  const c = createRect({ x: 20, zIndex: 2 });
  const elements = [a, b, c];
  for (const element of elements) yElements.set(element.id, element);
  const elementSync = createElementSync(yElements, useBoardStore.setState);
  useBoardStore.setState({
    yElements,
    elementSync,
    selectedIds: new Set(),
    selectionType: "none",
  });
  return { doc, yElements, elementSync, a, b, c };
}

afterEach(() => {
  useBoardStore.getState().reset();
});

test("операции порядка сохраняют прежние zIndex в Yjs", () => {
  const { doc, yElements, elementSync, a, b, c } = setup();
  const state = useBoardStore.getState;

  state().bringForward(new Set([a.id]));
  expect(zIndexes([yElements.get(a.id)!, yElements.get(b.id)!])).toEqual({
    [a.id]: 1,
    [b.id]: 0,
  });

  state().sendBackward(new Set([a.id]));
  expect(zIndexes([yElements.get(a.id)!, yElements.get(b.id)!])).toEqual({
    [a.id]: 0,
    [b.id]: 1,
  });

  state().bringToFront(new Set([b.id]));
  expect(yElements.get(b.id)?.zIndex).toBe(3);

  state().sendToBack(new Set([c.id]));
  expect(yElements.get(c.id)?.zIndex).toBe(-1);
  elementSync.destroy();
  doc.destroy();
});

test("выделение и удаление учитывают всю группу объекта", () => {
  const { doc, yElements, elementSync, a, b, c } = setup(true);
  const state = useBoardStore.getState;

  state().pureSelect(a.id);
  expect(useBoardStore.getState().selectedIds).toEqual(new Set([a.id, b.id]));

  state().toggleSelect(a.id);
  expect(useBoardStore.getState().selectedIds).toEqual(new Set());

  state().pureSelectMany(new Set([a.id, c.id]));
  state().toggleSelectMany(new Set([a.id, c.id]));
  expect(useBoardStore.getState().selectedIds).toEqual(new Set());

  state().pureSelect(a.id);
  state().removeSelectedElements();

  expect(yElements.has(a.id)).toBe(false);
  expect(yElements.has(b.id)).toBe(false);
  expect(yElements.has(c.id)).toBe(true);
  expect(useBoardStore.getState().selectedIds).toEqual(new Set());
  elementSync.destroy();
  doc.destroy();
});

test("смена слоя потокового штриха не копирует points в объект элемента", () => {
  const { doc, yElements, elementSync } = setup();
  const draw = createDraw({ points: [0, 0], zIndex: 3 });
  yElements.set(draw.id, draw);
  elementSync.beginStroke(draw.id);
  elementSync.appendStroke(draw.id, [4, 5]);
  elementSync.flush();

  useBoardStore.getState().bringToFront(new Set([draw.id]));

  const stored = yElements.get(draw.id);
  expect(stored?.type === "draw" ? stored.points : undefined).toEqual([]);
  expect(
    doc.getMap<YArray<number>>("elementPoints").get(draw.id)?.toArray(),
  ).toEqual([0, 0, 4, 5]);
  elementSync.destroy();
  doc.destroy();
});
