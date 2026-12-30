import type Konva from "konva";
import { useCallback, useEffect, useRef } from "react";

import { useFlushableFrame } from "@/shared/lib/hooks";

import { useBoardStore } from "../core";

import { shouldPan } from "./useViewport";

interface UseDragElementsProps {
  canEdit: boolean;
}

export const useDragElements = ({ canEdit }: UseDragElementsProps) => {
  const dragStartRef = useRef({ x: 0, y: 0 });

  const stopListeners = useRef(() => {});

  // ── Pure core ──

  const beginDrag = useCallback((clientX: number, clientY: number) => {
    dragStartRef.current = { x: clientX, y: clientY };
  }, []);

  const moveDrag = useCallback((clientX: number, clientY: number) => {
    const { elementSync, selectedIds, viewport } = useBoardStore.getState();

    const deltaX = (clientX - dragStartRef.current.x) / viewport.scale;
    const deltaY = (clientY - dragStartRef.current.y) / viewport.scale;

    if (!elementSync || (!deltaX && !deltaY)) return;
    selectedIds.forEach((id) => {
      const element = elementSync.get(id);
      if (!element) return;
      elementSync.stage(id, { x: element.x + deltaX, y: element.y + deltaY });
    });

    dragStartRef.current = { x: clientX, y: clientY };
  }, []);

  // ── Pointer (mouse/pen — touch фильтруется) ──

  const onPointerMove = useFlushableFrame((e: PointerEvent) => {
    moveDrag(e.clientX, e.clientY);
  });

  const onPointerUp = useCallback(() => {
    onPointerMove.flush();
    useBoardStore.getState().elementSync?.flush();
    stopListeners.current();
  }, [onPointerMove]);

  const startPointerDrag = useCallback(
    (e: Konva.KonvaEventObject<PointerEvent>) => {
      if (e.evt.pointerType === "touch") return;
      if (!canEdit || shouldPan(e.evt)) return;
      if (e.evt.button !== 0) return;

      const { tool } = useBoardStore.getState();
      if (tool !== "select") return;

      beginDrag(e.evt.clientX, e.evt.clientY);

      window.addEventListener("pointermove", onPointerMove);
      window.addEventListener("pointerup", onPointerUp);
      window.addEventListener("pointercancel", onPointerUp);

      stopListeners.current = () => {
        window.removeEventListener("pointermove", onPointerMove);
        window.removeEventListener("pointerup", onPointerUp);
        window.removeEventListener("pointercancel", onPointerUp);
      };
    },
    [canEdit, beginDrag, onPointerMove, onPointerUp],
  );

  // ── Touch ──

  const onTouchDragMove = useFlushableFrame((e: TouchEvent) => {
    if (e.touches.length >= 2) {
      useBoardStore.getState().elementSync?.flush();
      stopListeners.current();
      return;
    }

    const touch = e.touches[0];
    if (touch) moveDrag(touch.clientX, touch.clientY);
  });

  const onTouchDragEnd = useCallback(() => {
    onTouchDragMove.flush();
    useBoardStore.getState().elementSync?.flush();
    stopListeners.current();
  }, [onTouchDragMove]);

  const startTouchDrag = useCallback(
    (e: Konva.KonvaEventObject<TouchEvent>) => {
      if (!canEdit) return;

      const { tool } = useBoardStore.getState();
      if (tool !== "select") return;

      const touch = e.evt.touches[0];

      beginDrag(touch.clientX, touch.clientY);

      window.addEventListener("touchmove", onTouchDragMove);
      window.addEventListener("touchend", onTouchDragEnd);
      window.addEventListener("touchcancel", onTouchDragEnd);

      stopListeners.current = () => {
        window.removeEventListener("touchmove", onTouchDragMove);
        window.removeEventListener("touchend", onTouchDragEnd);
        window.removeEventListener("touchcancel", onTouchDragEnd);
      };
    },
    [canEdit, beginDrag, onTouchDragMove, onTouchDragEnd],
  );

  useEffect(() => {
    return () => stopListeners.current();
  }, []);

  return { startPointerDrag, startTouchDrag };
};
