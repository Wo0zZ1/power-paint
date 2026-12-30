import type { KonvaEventObject } from "konva/lib/Node";
import { useCallback, useEffect, useRef } from "react";

import { DEFAULT_CAPTURE_TIMEOUT } from "@/shared/constants";
import { useFlushableFrame } from "@/shared/lib/hooks";

import { useBoardStore } from "../core";
import { screenToCanvas } from "../lib";
import { createDraw } from "../types";

export const useDrawing = () => {
  const strokeIdRef = useRef<string | null>(null);
  const originRef = useRef({ x: 0, y: 0 });
  const hasMoved = useRef(false);
  const containerRectRef = useRef<DOMRect | null>(null);

  const stopListeners = useRef(() => {});

  // ── Pure core ──

  const beginDraw = useCallback((layerX: number, layerY: number) => {
    const { viewport, undoManager, currentStrokeColor, currentStrokeWidth } =
      useBoardStore.getState();

    if (undoManager) {
      undoManager.stopCapturing();
      undoManager.captureTimeout = Number.MAX_SAFE_INTEGER;
    }

    const [cx, cy] = screenToCanvas(layerX, layerY, viewport);

    originRef.current = { x: cx, y: cy };
    hasMoved.current = false;

    const draw = createDraw({
      x: cx,
      y: cy,
      points: [0, 0],
      strokeColor: currentStrokeColor,
      strokeWidth: currentStrokeWidth,
    });
    strokeIdRef.current = draw.id;

    const { yElements, addElement, elementSync } = useBoardStore.getState();
    yElements?.doc?.transact(() => {
      addElement(draw);
      elementSync?.beginStroke(draw.id);
    });
  }, []);

  const moveDraw = useCallback((layerX: number, layerY: number) => {
    if (!strokeIdRef.current) return;

    const viewport = useBoardStore.getState().viewport;
    const [cx, cy] = screenToCanvas(layerX, layerY, viewport);
    const point = [cx - originRef.current.x, cy - originRef.current.y];

    hasMoved.current = true;
    useBoardStore
      .getState()
      .elementSync?.appendStroke(strokeIdRef.current, point);
  }, []);

  const endDraw = useCallback(() => {
    if (!strokeIdRef.current) return;

    const { undoManager } = useBoardStore.getState();
    if (!hasMoved.current) {
      useBoardStore.getState().removeElement(strokeIdRef.current);
      strokeIdRef.current = null;
      if (undoManager) {
        undoManager.captureTimeout = DEFAULT_CAPTURE_TIMEOUT;
        undoManager.stopCapturing();
      }
      return;
    }

    useBoardStore.getState().elementSync?.finishStroke(strokeIdRef.current);
    strokeIdRef.current = null;

    if (undoManager) {
      undoManager.captureTimeout = DEFAULT_CAPTURE_TIMEOUT;
      undoManager.stopCapturing();
    }
  }, []);

  const cancelDraw = useCallback(() => {
    if (!strokeIdRef.current) return;

    useBoardStore.getState().removeElement(strokeIdRef.current);
    strokeIdRef.current = null;

    const { undoManager } = useBoardStore.getState();
    if (undoManager) {
      undoManager.captureTimeout = DEFAULT_CAPTURE_TIMEOUT;
      undoManager.stopCapturing();
    }
  }, []);

  // ── Pointer ──

  const onPointerMove = useFlushableFrame((e: PointerEvent) => {
    if (!containerRectRef.current) return;
    moveDraw(
      e.clientX - containerRectRef.current.left,
      e.clientY - containerRectRef.current.top,
    );
  });

  const onPointerUp = useCallback(() => {
    onPointerMove.flush();
    endDraw();
    stopListeners.current();
  }, [onPointerMove, endDraw]);

  const startPointerDraw = useCallback(
    (e: KonvaEventObject<PointerEvent>) => {
      if (e.evt.pointerType === "touch") return;

      const stage = e.target.getStage();
      if (!stage) return;

      const rect = stage.container().getBoundingClientRect();
      containerRectRef.current = rect;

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

  // ── Touch ──

  const onTouchDrawMove = useFlushableFrame((e: TouchEvent) => {
    if (e.touches.length >= 2) {
      cancelDraw();
      stopListeners.current();
      return;
    }
    const touch = e.touches[0];
    if (!touch || !containerRectRef.current) return;
    moveDraw(
      touch.clientX - containerRectRef.current.left,
      touch.clientY - containerRectRef.current.top,
    );
  });

  const onTouchDrawEnd = useCallback(() => {
    onTouchDrawMove.flush();
    endDraw();
    stopListeners.current();
  }, [onTouchDrawMove, endDraw]);

  const startTouchDraw = useCallback(
    (e: KonvaEventObject<TouchEvent>) => {
      const touch = e.evt.touches[0];
      if (!touch) return;
      const stage = e.target.getStage();
      if (!stage) return;
      const rect = stage.container().getBoundingClientRect();
      containerRectRef.current = rect;

      beginDraw(touch.clientX - rect.left, touch.clientY - rect.top);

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
      if (strokeIdRef.current) {
        const { undoManager } = useBoardStore.getState();
        if (undoManager) {
          undoManager.captureTimeout = DEFAULT_CAPTURE_TIMEOUT;
          undoManager.stopCapturing();
        }
      }
    };
  }, []);

  return { startPointerDraw, startTouchDraw };
};
