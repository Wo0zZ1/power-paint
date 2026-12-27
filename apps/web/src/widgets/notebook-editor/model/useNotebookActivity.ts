"use client";

import type { HocuspocusProvider } from "@hocuspocus/provider";
import type { Editor } from "@tiptap/core";
import { useCallback, useEffect, useRef } from "react";

import { HOVER_RETENTION_MS, PRESENCE_HEARTBEAT_MS } from "@/shared/constants";
import { resolveActiveBlock } from "@/shared/lib/collaboration/activeBlock";
import type { AwarenessActivity } from "@/shared/lib/collaboration/types";

import {
  getPointBlockId,
  getScrolledBlockId,
  getSelectedBlockId,
} from "./editorBlocks";

export const useNotebookActivity = ({
  editor,
  provider,
  resourceId,
  pageId,
  canEdit,
}: {
  editor: Editor | null;
  provider: HocuspocusProvider;
  resourceId: string;
  pageId: string;
  canEdit: boolean;
}) => {
  const currentRef = useRef<AwarenessActivity | null>(null);

  const publish = useCallback(
    (source: AwarenessActivity["source"], blockId: string | null) => {
      const current = currentRef.current;
      if (
        current?.source === source &&
        current.blockId === blockId &&
        current.pageId === pageId
      )
        return;
      const activity: AwarenessActivity = {
        resourceId,
        pageId,
        blockId,
        source,
        updatedAt: Date.now(),
      };
      currentRef.current = activity;
      provider.setAwarenessField("activity", activity);
    },
    [pageId, provider, resourceId],
  );

  useEffect(() => {
    if (!editor) return;
    if (!canEdit) {
      currentRef.current = null;
      provider.setAwarenessField("activity", null);
      return;
    }

    const dom = editor.view.dom;
    let focused: string | null = null;
    let hovered: string | null = null;
    let hoverExpiresAt: number | null = null;
    let scrolled = getScrolledBlockId(editor);
    let hoverTimer: ReturnType<typeof setTimeout> | null = null;

    const clearHoverTimer = () => {
      if (hoverTimer) clearTimeout(hoverTimer);
      hoverTimer = null;
    };

    const update = () => {
      const now = Date.now();
      const blockId = resolveActiveBlock({
        focused,
        hovered,
        hoverExpiresAt,
        scrolled,
        now,
      });
      const source = focused
        ? "focus"
        : hovered && hoverExpiresAt && hoverExpiresAt > now
          ? "pointer"
          : "scroll";
      publish(source, blockId);
    };

    const scheduleHoverFallback = () => {
      clearHoverTimer();
      hoverTimer = setTimeout(() => {
        hovered = null;
        hoverExpiresAt = null;
        scrolled = getScrolledBlockId(editor);
        update();
      }, HOVER_RETENTION_MS);
    };

    const handleFocusIn = () => {
      focused = getSelectedBlockId(editor);
      hovered = null;
      hoverExpiresAt = null;
      clearHoverTimer();
      update();
    };
    const handleFocusOut = () => {
      focused = null;
      scrolled = getScrolledBlockId(editor);
      update();
    };
    const handleSelection = () => {
      if (!focused) return;
      focused = getSelectedBlockId(editor);
      update();
    };
    const handleTransaction = () => {
      if (focused) focused = getSelectedBlockId(editor);
      else scrolled = getScrolledBlockId(editor);
      update();
    };
    const handlePointerMove = (event: PointerEvent) => {
      if (focused || event.pointerType === "touch") return;
      hovered = getPointBlockId(editor, event.target);
      hoverExpiresAt = Date.now() + HOVER_RETENTION_MS;
      scheduleHoverFallback();
      update();
    };
    const handlePointerLeave = () => {
      if (!focused && hovered) scheduleHoverFallback();
    };
    const handleScroll = () => {
      if (focused) return;
      clearHoverTimer();
      hovered = null;
      hoverExpiresAt = null;
      scrolled = getScrolledBlockId(editor);
      update();
    };

    update();
    dom.addEventListener("focusin", handleFocusIn);
    dom.addEventListener("focusout", handleFocusOut);
    dom.addEventListener("pointermove", handlePointerMove);
    dom.addEventListener("pointerleave", handlePointerLeave);
    window.addEventListener("scroll", handleScroll, true);
    editor.on("selectionUpdate", handleSelection);
    editor.on("transaction", handleTransaction);
    const heartbeat = setInterval(() => {
      const current = currentRef.current;
      if (!current) return;
      const activity = { ...current, updatedAt: Date.now() };
      currentRef.current = activity;
      provider.setAwarenessField("activity", activity);
    }, PRESENCE_HEARTBEAT_MS);

    return () => {
      clearHoverTimer();
      clearInterval(heartbeat);
      dom.removeEventListener("focusin", handleFocusIn);
      dom.removeEventListener("focusout", handleFocusOut);
      dom.removeEventListener("pointermove", handlePointerMove);
      dom.removeEventListener("pointerleave", handlePointerLeave);
      window.removeEventListener("scroll", handleScroll, true);
      editor.off("selectionUpdate", handleSelection);
      editor.off("transaction", handleTransaction);
      currentRef.current = null;
      provider.setAwarenessField("activity", null);
    };
  }, [canEdit, editor, pageId, provider, publish, resourceId]);
};
