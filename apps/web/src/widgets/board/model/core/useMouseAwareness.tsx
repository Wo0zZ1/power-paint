import type { PointerEvent, TouchEvent } from "react";
import { useCallback, useEffect, useMemo } from "react";

import { screenToCanvas } from "../lib";

import { createCursorSender } from "./cursorSender";
import { useBoardStore } from "./useBoardStore";

export const useMouseAwareness = () => {
  const provider = useBoardStore((s) => s.provider);
  const sender = useMemo(
    () =>
      createCursorSender((point: { x: number; y: number }) => {
        provider?.setAwarenessField("cursor", point);
      }),
    [provider],
  );
  useEffect(() => sender.cancel, [sender]);

  const hideCursor = useCallback(() => {
    sender.cancel();
    if (provider?.awareness?.getLocalState()?.cursor)
      provider.setAwarenessField("cursor", null);
  }, [provider, sender]);

  const move = useCallback(
    (x: number, y: number, rect: DOMRect) => {
      const { viewport } = useBoardStore.getState();
      const [cx, cy] = screenToCanvas(x - rect.left, y - rect.top, viewport);
      sender.move({ x: cx, y: cy });
    },
    [sender],
  );

  const handlePointerMove = useCallback(
    (e: PointerEvent<HTMLDivElement>) => {
      if (e.pointerType === "touch") return;
      const rect = e.currentTarget.getBoundingClientRect();
      move(e.clientX, e.clientY, rect);
    },
    [move],
  );

  const handleTouchMove = useCallback(
    (e: TouchEvent<HTMLDivElement>) => {
      if (e.touches.length >= 2) {
        hideCursor();
        return;
      }

      const touch = e.touches[0];
      if (!touch) return;

      const rect = e.currentTarget.getBoundingClientRect();
      move(touch.clientX, touch.clientY, rect);
    },
    [move, hideCursor],
  );

  return { handleTouchMove, handlePointerMove, handlePointerLeave: hideCursor };
};
