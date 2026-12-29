import * as Y from "yjs";

import type { ElementType } from "../types";

export const ELEMENT_POINTS_ROOT = "elementPoints";

export const createElementPoints = (
  doc: Y.Doc | null,
  publish: (id: string, points: number[]) => void,
) => {
  const source = doc?.getMap<Y.Array<number>>(ELEMENT_POINTS_ROOT);
  // Одно наблюдение на доску. При создании и удалении линии меняется и elements.
  const onPoints = (events: Y.YEvent<Y.AbstractType<unknown>>[]) => {
    for (const event of events) {
      if (!(event instanceof Y.YArrayEvent)) continue;
      const [id] = event.path;
      if (typeof id === "string") publish(id, event.target.toArray());
    }
  };
  source?.observeDeep(onPoints);

  return {
    has: (id: string) => source?.has(id) ?? false,
    read(id: string, element: ElementType): ElementType {
      if (element.type !== "draw" || element.points.length) return element;
      const list = source?.get(id);
      return list ? { ...element, points: list.toArray() } : element;
    },
    begin(id: string, points: number[]) {
      if (!source || source.has(id)) return;
      const list = new Y.Array<number>();
      list.push(points);
      source.set(id, list);
    },
    append(id: string, points: number[]) {
      source?.get(id)?.push(points);
    },
    replace(id: string, points: number[]) {
      const list = source?.get(id);
      if (!list) return;
      list.doc?.transact(() => {
        list.delete(0, list.length);
        list.insert(0, points);
      });
    },
    remove(id: string) {
      source?.delete(id);
    },
    destroy() {
      source?.unobserveDeep(onPoints);
    },
  };
};
