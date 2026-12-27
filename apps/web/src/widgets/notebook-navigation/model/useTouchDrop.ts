import type { NotebookPage } from "@power-paint/contracts";
import { useEffect, useRef, type PointerEvent } from "react";

import { dropPlacement, planPageDrop, type PageDropTarget } from "./pageDrop";

export function useTouchDrop(
  enabled: boolean,
  pages: NotebookPage[],
  indicate: (target: PageDropTarget | null) => void,
  drop: (id: string, target: PageDropTarget) => Promise<boolean>,
) {
  const pending = useRef<{
    pointer: number;
    start: number;
    x: number;
    y: number;
    active: boolean;
  } | null>(null);
  const suppress = useRef(false);
  useEffect(() => {
    if (!enabled) {
      pending.current = null;
      indicate(null);
    }
  }, [enabled, indicate]);
  function cancel() {
    pending.current = null;
    indicate(null);
  }
  function target(event: PointerEvent<HTMLSpanElement>) {
    const group = event.currentTarget.closest('[role="group"]');
    if (!group) return null;
    const bounds = group.getBoundingClientRect();
    if (event.clientY < bounds.top + 20) group.scrollTop -= 12;
    if (event.clientY > bounds.bottom - 20) group.scrollTop += 12;
    const row = document
      .elementFromPoint(event.clientX, event.clientY)
      ?.closest<HTMLElement>("[data-page-id]");
    if (!row || !group.contains(row) || !row.dataset.pageId) return null;
    const rect = row.getBoundingClientRect();
    return {
      targetId: row.dataset.pageId,
      placement: dropPlacement(event.clientY - rect.top, rect.height),
    };
  }
  return {
    allowClick: () => !suppress.current,
    handle: (id: string) => ({
      onPointerDown(e: PointerEvent<HTMLSpanElement>) {
        suppress.current = false;
        if (!enabled || e.pointerType !== "touch" || !e.isPrimary) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        pending.current = {
          pointer: e.pointerId,
          x: e.clientX,
          y: e.clientY,
          start: e.timeStamp,
          active: false,
        };
      },
      onPointerMove(e: PointerEvent<HTMLSpanElement>) {
        const p = pending.current;
        if (!p || p.pointer !== e.pointerId || !enabled) return;
        if (!p.active) {
          if (Math.hypot(e.clientX - p.x, e.clientY - p.y) < 7) return;
          suppress.current = true;
          if (e.timeStamp - p.start < 200) {
            cancel();
            return;
          }
          p.active = true;
        }
        const next = target(e);
        indicate(next && planPageDrop(pages, id, next) ? next : null);
      },
      onPointerUp(e: PointerEvent<HTMLSpanElement>) {
        const p = pending.current;
        if (!p || p.pointer !== e.pointerId) return;
        cancel();
        if (p.active && enabled) {
          const next = target(e);
          if (next) void drop(id, next);
        }
      },
      onPointerCancel: cancel,
      onLostPointerCapture: cancel,
    }),
    resetClick: () => {
      suppress.current = false;
    },
  };
}
