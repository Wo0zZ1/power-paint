import type { KonvaEventObject } from "konva/lib/Node";
import { useCallback, useEffect, useRef } from "react";

import {
  DEFAULT_CAPTURE_TIMEOUT,
  MIN_TEXT_HEIGHT,
  MIN_TEXT_WIDTH,
} from "@/shared/constants";
import { useFlushableFrame } from "@/shared/lib/hooks";

import { useBoardStore } from "../core";
import { screenToCanvas } from "../lib";
import { createText } from "../types";

export const useTextDrawing = () => {
  const shapeIdRef = useRef<string | null>(null);
  const originRef = useRef({ x: 0, y: 0 });

  const stopListeners = useRef(() => {});

  const beginDraw = useCallback((layerX: number, layerY: number) => {
    const { viewport, undoManager } = useBoardStore.getState();

    if (undoManager) {
      undoManager.stopCapturing();
      undoManager.captureTimeout = Number.MAX_SAFE_INTEGER;
    }

    const [cx, cy] = screenToCanvas(layerX, layerY, viewport);
    originRef.current = { x: cx, y: cy };

    const shape = createText({ x: cx, y: cy });
    shapeIdRef.current = shape.id;

    useBoardStore.getState().addElement(shape);
  }, []);

  const moveDraw = useCallback(
    (layerX: number, layerY: number, shiftKey: boolean) => {
      if (!shapeIdRef.current) return;

      const viewport = useBoardStore.getState().viewport;
      const [cx, cy] = screenToCanvas(layerX, layerY, viewport);

      const origin = originRef.current;

      let width = Math.abs(cx - origin.x);
      let height = Math.abs(cy - origin.y);

      if (shiftKey) {
        const size = Math.max(width, height);
        width = size;
        height = size;
      }

      const minX = cx < origin.x ? origin.x - width : origin.x;
      const minY = cy < origin.y ? origin.y - height : origin.y;

      useBoardStore.getState().elementSync?.stage(shapeIdRef.current, {
        x: minX,
        y: minY,
        width: Math.max(width, MIN_TEXT_WIDTH),
        height: Math.max(height, MIN_TEXT_HEIGHT),
      });
    },
    [],
  );

  const endDraw = useCallback(() => {
    if (!shapeIdRef.current) return;

    const { undoManager, setTool, pureSelect, setSelectionType } =
      useBoardStore.getState();
    useBoardStore.getState().elementSync?.flush();
    const currentId = shapeIdRef.current;
    shapeIdRef.current = null;

    if (undoManager) {
      undoManager.captureTimeout = DEFAULT_CAPTURE_TIMEOUT;
      undoManager.stopCapturing();
    }

    setTool("select");
    pureSelect(currentId);
    setSelectionType("transform");
  }, []);

  const cancelDraw = useCallback(() => {
    if (!shapeIdRef.current) return;

    useBoardStore.getState().removeElement(shapeIdRef.current);
    shapeIdRef.current = null;

    const { undoManager } = useBoardStore.getState();
    if (undoManager) {
      undoManager.captureTimeout = DEFAULT_CAPTURE_TIMEOUT;
      undoManager.stopCapturing();
    }
  }, []);

  const stageRectRef = useRef<DOMRect | null>(null);

  const onPointerMove = useFlushableFrame((e: PointerEvent) => {
    if (!stageRectRef.current) return;
    moveDraw(
      e.clientX - stageRectRef.current.left,
      e.clientY - stageRectRef.current.top,
      e.shiftKey,
    );
  });

  const onPointerUp = useCallback(() => {
    onPointerMove.flush();
    endDraw();
    stopListeners.current();
  }, [onPointerMove, endDraw]);

  const startPointerTextDraw = useCallback(
    (e: KonvaEventObject<PointerEvent>) => {
      if (e.evt.pointerType === "touch") return;

      const stage = e.target.getStage();
      if (!stage) return;

      const rect = stage.container().getBoundingClientRect();
      stageRectRef.current = rect;

      beginDraw(e.evt.clientX - rect.left, e.evt.clientY - rect.top);

      window.addEventListener("pointermove", onPointerMove);
      window.addEventListener("pointerup", onPointerUp);
      window.addEventListener("pointercancel", onPointerUp);

      stopListeners.current = () => {
        window.removeEventListener("pointermove", onPointerMove);
        window.removeEventListener("pointerup", onPointerUp);
        window.removeEventListener("pointercancel", onPointerUp);
      };
    },
    [beginDraw, onPointerMove, onPointerUp],
  );

  const onTouchDrawMove = useFlushableFrame((e: TouchEvent) => {
    if (e.touches.length >= 2) {
      cancelDraw();
      stopListeners.current();
      return;
    }
    const touch = e.touches[0];
    if (!touch || !stageRectRef.current) return;
    moveDraw(
      touch.clientX - stageRectRef.current.left,
      touch.clientY - stageRectRef.current.top,
      false,
    );
  });

  const onTouchDrawEnd = useCallback(() => {
    onTouchDrawMove.flush();
    endDraw();
    stopListeners.current();
  }, [onTouchDrawMove, endDraw]);

  const startTouchTextDraw = useCallback(
    (e: KonvaEventObject<TouchEvent>) => {
      const touch = e.evt.touches[0];
      if (!touch) return;

      const stage = e.target.getStage();
      if (!stage) return;

      const stageRect = stage.container().getBoundingClientRect();
      stageRectRef.current = stageRect;

      beginDraw(touch.clientX - stageRect.left, touch.clientY - stageRect.top);

      window.addEventListener("touchmove", onTouchDrawMove);
      window.addEventListener("touchend", onTouchDrawEnd);
      window.addEventListener("touchcancel", onTouchDrawEnd);

      stopListeners.current = () => {
        window.removeEventListener("touchmove", onTouchDrawMove);
        window.removeEventListener("touchend", onTouchDrawEnd);
        window.removeEventListener("touchcancel", onTouchDrawEnd);
      };
    },
    [beginDraw, onTouchDrawMove, onTouchDrawEnd],
  );

  useEffect(() => {
    return () => {
      stopListeners.current();
      if (shapeIdRef.current) {
        const { undoManager } = useBoardStore.getState();
        if (undoManager) {
          undoManager.captureTimeout = DEFAULT_CAPTURE_TIMEOUT;
          undoManager.stopCapturing();
        }
      }
    };
  }, []);

  return {
    startPointerTextDraw,
    startTouchTextDraw,
  };
};
