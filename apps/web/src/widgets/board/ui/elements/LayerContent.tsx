"use client";

import { memo, useCallback, useMemo, useSyncExternalStore } from "react";
import { useShallow } from "zustand/react/shallow";

import { useBoardStore, useDragElements } from "../../model";
import type { ElementSync } from "../../model/core/elementSync";
import { createVisibleIdsSelector } from "../../model/core/viewportCulling";

import { Element } from "./Element";

interface LayerContentProps {
  canEdit: boolean;
  width: number;
  height: number;
}

type DragHandlers = ReturnType<typeof useDragElements>;
type SyncedElementProps = DragHandlers & {
  sync: ElementSync;
  id: string;
  canEdit: boolean;
  visible: boolean;
};

const MemoizedElement = memo(Element);

const SyncedElement = memo(function SyncedElement({
  sync,
  id,
  canEdit,
  visible,
  startPointerDrag,
  startTouchDrag,
}: SyncedElementProps) {
  const subscribe = useCallback(
    (listener: () => void) => sync.subscribe(id, listener),
    [id, sync],
  );
  const element = useSyncExternalStore(subscribe, () => sync.get(id));
  if (!element) return null;
  return (
    <MemoizedElement
      element={element}
      canEdit={canEdit}
      visible={visible}
      onPointerDown={startPointerDrag}
      onTouchStart={startTouchDrag}
    />
  );
});

export const LayerContent = memo(function LayerContent({
  canEdit,
  width,
  height,
}: LayerContentProps) {
  const sync = useBoardStore((s) => s.elementSync);
  const orderedIds = useBoardStore((s) => s.orderedIds);
  const { startPointerDrag, startTouchDrag } = useDragElements({ canEdit });
  const selectVisibleIds = useMemo(
    () => createVisibleIdsSelector(width, height),
    [width, height],
  );
  const visibleIds = useBoardStore(useShallow(selectVisibleIds));
  const visibleSet = useMemo(() => new Set(visibleIds), [visibleIds]);

  if (!sync) return null;
  return orderedIds.map((id) => (
    <SyncedElement
      key={id}
      id={id}
      sync={sync}
      canEdit={canEdit}
      visible={visibleSet.has(id)}
      startPointerDrag={startPointerDrag}
      startTouchDrag={startTouchDrag}
    />
  ));
});
