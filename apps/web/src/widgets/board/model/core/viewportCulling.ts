import { getElementBounds } from "../lib/elementBounds";
import type { ElementType, Viewport } from "../types";

const CULLING_PADDING = 64;

export const getVisibleElementIds = (
  elements: Iterable<ElementType>,
  viewport: Viewport,
  width: number,
  height: number,
) => {
  const left = -viewport.x / viewport.scale - CULLING_PADDING;
  const top = -viewport.y / viewport.scale - CULLING_PADDING;
  const right = (width - viewport.x) / viewport.scale + CULLING_PADDING;
  const bottom = (height - viewport.y) / viewport.scale + CULLING_PADDING;
  const visible = new Set<string>();

  for (const element of elements) {
    const bounds = getElementBounds(element);
    const stroke = "strokeWidth" in element ? element.strokeWidth / 2 : 0;
    if (
      bounds.maxX + stroke >= left &&
      bounds.minX - stroke <= right &&
      bounds.maxY + stroke >= top &&
      bounds.minY - stroke <= bottom
    )
      visible.add(element.id);
  }
  return visible;
};

interface VisibilityState {
  elements: Map<string, ElementType>;
  orderedIds: string[];
  viewport: Viewport;
}

export const createVisibleIdsSelector = (width: number, height: number) => {
  let previousElements: VisibilityState["elements"] | undefined;
  let previousOrder: string[] | undefined;
  let previousViewport: Viewport | undefined;
  let result: string[] = [];

  return (state: VisibilityState) => {
    if (
      previousElements === state.elements &&
      previousOrder === state.orderedIds &&
      previousViewport === state.viewport
    )
      return result;

    const visible = getVisibleElementIds(
      state.elements.values(),
      state.viewport,
      width,
      height,
    );
    const next = state.orderedIds.filter((id) => visible.has(id));
    if (
      next.length !== result.length ||
      next.some((id, index) => id !== result[index])
    )
      result = next;

    previousElements = state.elements;
    previousOrder = state.orderedIds;
    previousViewport = state.viewport;
    return result;
  };
};
