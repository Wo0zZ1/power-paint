import type * as Y from "yjs";

import type { ElementType } from "../types";

import { createElementPoints } from "./elementPoints";
import { createRemoteMotion, type RemoteMotionOptions } from "./remoteMotion";

const GESTURE_INTERVAL_MS = 50;

export type Geometry = Partial<Pick<ElementType, "x" | "y" | "rotation">> & {
  width?: number;
  height?: number;
  points?: number[];
};

interface Snapshot {
  elements: Map<string, ElementType>;
  orderedIds: string[];
}

const normalize = (element: ElementType) =>
  element.zIndex == null ? { ...element, zIndex: 0 } : element;

const order = (elements: Snapshot["elements"]) =>
  Array.from(elements.values())
    .sort((a, b) => a.zIndex - b.zIndex)
    .map((element) => element.id);

export function createElementSync(
  source: Y.Map<ElementType>,
  publish: (snapshot: Snapshot) => void,
  motionOptions: RemoteMotionOptions = {},
) {
  let elements = new Map<string, ElementType>();
  let orderedIds: string[] = [];
  const pending = new Map<string, Geometry>();
  const appended = new Map<string, number[]>();
  const localStrokes = new Set<string>();
  const previews = new Map<string, ElementType>();
  const listeners = new Map<string, Set<() => void>>();
  let timer: ReturnType<typeof setTimeout> | undefined;
  let writing = false;

  const notify = (id: string) =>
    listeners.get(id)?.forEach((listener) => listener());
  const remoteMotion = createRemoteMotion(notify, motionOptions);

  const rebasePreview = (id: string, element: ElementType) => {
    const patch = pending.get(id);
    const tail = appended.get(id);
    if (tail && element.type === "draw") {
      previews.set(id, {
        ...element,
        ...patch,
        points: element.points.concat(tail),
      });
    } else if (patch) previews.set(id, { ...element, ...patch });
    else return false;
    return true;
  };

  const onPointsChange = (id: string, points: number[]) => {
    const current = source.get(id);
    if (current?.type !== "draw" || current.points.length) return;

    const element = normalize({ ...current, points });
    elements = new Map(elements).set(id, element);
    if (!rebasePreview(id, element)) previews.delete(id);
    remoteMotion.cancel(id);
    publish({ elements, orderedIds });
    if (!writing) notify(id);
  };

  const pointLists = createElementPoints(source.doc, onPointsChange);
  elements = new Map(
    Array.from(source, ([id, element]) => [
      id,
      pointLists.read(id, normalize(element)),
    ]),
  );
  orderedIds = order(elements);

  function subscribe(id: string, listener: () => void) {
    const group = listeners.get(id) ?? new Set();
    listeners.set(id, group);
    group.add(listener);
    return () => {
      group.delete(listener);
      if (!group.size) listeners.delete(id);
    };
  }

  function onChange({ keysChanged, transaction }: Y.YMapEvent<ElementType>) {
    const next = new Map(elements);
    const changed: string[] = [];
    let reorder = false;
    for (const id of keysChanged) {
      const previous =
        previews.get(id) ?? remoteMotion.get(id) ?? elements.get(id);
      const current = source.get(id);
      if (!current) {
        changed.push(id);
        next.delete(id);
        localStrokes.delete(id);
        pending.delete(id);
        appended.delete(id);
        previews.delete(id);
        remoteMotion.cancel(id);
        if (transaction.local && pointLists.has(id)) pointLists.remove(id);
        reorder = true;
        continue;
      }

      const element = pointLists.read(id, normalize(current));
      if (elements.get(id)?.zIndex !== element.zIndex) reorder = true;
      next.set(id, element);

      // Во время жеста другой участник мог изменить оформление объекта.
      if (rebasePreview(id, element)) {
        remoteMotion.cancel(id);
      } else {
        const rendered = previews.get(id);
        previews.delete(id);
        if (!transaction.local && previous) {
          if (remoteMotion.set(id, previous, element)) {
            changed.push(id);
            continue;
          }
        } else remoteMotion.cancel(id);
        if (rendered === element || (writing && rendered)) continue;
      }
      changed.push(id);
    }
    elements = next;
    if (reorder) orderedIds = order(elements);
    publish({ elements, orderedIds });
    changed.forEach(notify);
  }

  function flush() {
    clearTimeout(timer);
    timer = undefined;
    if (!pending.size && !appended.size) return;

    const pendingBatch = new Map(pending);
    const appendedBatch = new Map(appended);
    const ids = new Set([...pendingBatch.keys(), ...appendedBatch.keys()]);
    pending.clear();
    appended.clear();
    writing = true;
    try {
      source.doc?.transact(() => {
        for (const id of ids) {
          const current = source.get(id);
          if (!current) continue;
          const element = previews.get(id);
          if (!element) continue;

          const patch = pendingBatch.get(id);
          const points = appendedBatch.get(id);
          if (
            current.type === "draw" &&
            !current.points.length &&
            pointLists.has(id)
          ) {
            if (points?.length) pointLists.append(id, points);
            if (patch?.points) pointLists.replace(id, patch.points);
            if (patch && Object.keys(patch).some((key) => key !== "points"))
              source.set(id, { ...element, points: [] });
          } else if (patch) source.set(id, element);
        }
      });
    } finally {
      writing = false;
    }
  }

  function stage(id: string, changes: Geometry) {
    const element = elements.get(id);
    if (!element) return;
    remoteMotion.cancel(id);
    const patch = { ...pending.get(id), ...changes };
    pending.set(id, patch);
    previews.set(id, { ...element, ...patch });
    timer ??= setTimeout(flush, GESTURE_INTERVAL_MS);
    notify(id);
  }

  function beginStroke(id: string) {
    const element = source.get(id);
    if (element?.type !== "draw" || pointLists.has(id)) return;
    localStrokes.add(id);
    remoteMotion.cancel(id);
    source.doc?.transact(() => {
      pointLists.begin(id, element.points);
      source.set(id, { ...element, points: [] });
    });
  }

  function appendStroke(id: string, points: number[]) {
    const element =
      previews.get(id) ?? remoteMotion.get(id) ?? elements.get(id);
    if (element?.type !== "draw" || !points.length) return;
    remoteMotion.cancel(id);
    if (!pointLists.has(id)) {
      stage(id, { points: element.points.concat(points) });
      return;
    }

    previews.set(id, {
      ...element,
      points: element.points.concat(points),
    });
    appended.set(id, (appended.get(id) ?? []).concat(points));
    timer ??= setTimeout(flush, GESTURE_INTERVAL_MS);
    notify(id);
  }

  function finishStroke(id: string) {
    if (!localStrokes.delete(id)) return;
    const element = previews.get(id) ?? elements.get(id);
    if (element?.type !== "draw" || !pointLists.has(id)) {
      flush();
      return;
    }

    // Старые клиенты читают points из элемента. Параллельная запись стиля
    // с пустыми points может победить в Y.Map, поэтому сохраняем и конец потока.
    const tail = appended.get(id);
    pending.delete(id);
    appended.delete(id);
    source.doc?.transact(() => {
      if (tail?.length) pointLists.append(id, tail);
      source.set(id, element);
    });
    if (!pending.size && !appended.size) {
      clearTimeout(timer);
      timer = undefined;
    }
  }

  source.observe(onChange);
  publish({ elements, orderedIds });

  return {
    subscribe,
    remove(id: string) {
      source.doc?.transact(() => {
        source.delete(id);
        pointLists.remove(id);
      });
    },
    get: (id: string) =>
      previews.get(id) ?? remoteMotion.get(id) ?? elements.get(id),
    stage,
    beginStroke,
    appendStroke,
    finishStroke,
    flush,
    destroy() {
      localStrokes.forEach(finishStroke);
      flush();
      source.unobserve(onChange);
      pointLists.destroy();
      remoteMotion.destroy();
      listeners.clear();
    },
  };
}

export type ElementSync = ReturnType<typeof createElementSync>;
