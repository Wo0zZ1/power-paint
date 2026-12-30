import { expandIdsWithGroups } from "../lib/grouping";
import type { ElementType } from "../types";

export type ElementOrder = "front" | "back" | "forward" | "backward";

export const getElementZIndex = (element: { zIndex?: number }) =>
  element.zIndex && !Number.isNaN(element.zIndex) ? element.zIndex : 0;

interface OrderParams {
  elements: Map<string, ElementType>;
  ids: Set<string>;
  direction: ElementOrder;
}

export const getElementOrderUpdates = ({
  elements,
  ids,
  direction,
}: OrderParams) => {
  const updates = new Map<string, Partial<ElementType>>();
  const effectiveIds = expandIdsWithGroups(elements, ids);
  if (!effectiveIds.size) return updates;

  const ordered = Array.from(elements.values())
    .sort((a, b) => getElementZIndex(a) - getElementZIndex(b))
    .map((element) => ({ id: element.id, zIndex: getElementZIndex(element) }));
  const original = new Map(
    ordered.map((element) => [element.id, element.zIndex]),
  );
  const write = (id: string, zIndex: number) => {
    if (elements.has(id)) updates.set(id, { zIndex });
  };

  if (direction === "front" || direction === "back") {
    const selected = ordered.filter((element) => effectiveIds.has(element.id));
    if (!selected.length) return updates;
    const extreme = ordered.reduce(
      (value, element) =>
        direction === "front"
          ? Math.max(value, element.zIndex)
          : Math.min(value, element.zIndex),
      direction === "front" ? -Infinity : Infinity,
    );
    selected.forEach((element, index) => {
      const zIndex =
        direction === "front"
          ? extreme + 1 + index
          : extreme - selected.length + index;
      write(element.id, zIndex);
    });
    return updates;
  }

  if (direction === "forward") {
    for (let index = ordered.length - 2; index >= 0; index--) {
      const current = ordered[index];
      const next = ordered[index + 1];
      if (effectiveIds.has(current.id) && !effectiveIds.has(next.id)) {
        [current.zIndex, next.zIndex] = [next.zIndex, current.zIndex];
        [ordered[index], ordered[index + 1]] = [next, current];
      }
    }
  } else {
    for (let index = 1; index < ordered.length; index++) {
      const previous = ordered[index - 1];
      const current = ordered[index];
      if (effectiveIds.has(current.id) && !effectiveIds.has(previous.id)) {
        [current.zIndex, previous.zIndex] = [previous.zIndex, current.zIndex];
        [ordered[index - 1], ordered[index]] = [current, previous];
      }
    }
  }

  ordered.forEach((element) => {
    if (original.get(element.id) !== element.zIndex)
      write(element.id, element.zIndex);
  });
  return updates;
};
