"use client";

import type { Editor } from "@tiptap/core";
import { useEffect, useState } from "react";

import { filterBlockPresence } from "@/shared/lib/collaboration/awareness";
import type { CollaborationAwarenessMap } from "@/shared/lib/collaboration/types";
import { BlockPresence } from "@/shared/ui/collaboration/BlockPresence";

interface BlockPresenceLayerProps {
  editor: Editor;
  awareness: CollaborationAwarenessMap;
  clientId: number;
  now: number;
  resourceId: string;
  pageId: string;
}

export function BlockPresenceLayer({
  editor,
  awareness,
  clientId,
  now,
  resourceId,
  pageId,
}: BlockPresenceLayerProps) {
  const [, setLayoutVersion] = useState(0);

  useEffect(() => {
    const update = () => setLayoutVersion((version) => version + 1);
    editor.on("transaction", update);
    window.addEventListener("resize", update);
    window.addEventListener("scroll", update, true);
    return () => {
      editor.off("transaction", update);
      window.removeEventListener("resize", update);
      window.removeEventListener("scroll", update, true);
    };
  }, [editor]);

  const blockIds = new Set<string>();
  awareness.forEach((state, id) => {
    if (id === clientId) return;
    if (state.activity?.resourceId !== resourceId) return;
    if (state.activity.pageId !== pageId || !state.activity.blockId) return;
    blockIds.add(state.activity.blockId);
  });

  return Array.from(blockIds).map((blockId) => {
    const position = Number(blockId);
    if (!Number.isInteger(position) || position < 0) return;
    if (position >= editor.state.doc.content.size) return;
    if (!editor.state.doc.nodeAt(position)) return;
    const dom = editor.view.nodeDOM(position);
    if (!(dom instanceof HTMLElement)) return;
    const states = Array.from(
      filterBlockPresence({
        states: awareness,
        clientId,
        resourceId,
        pageId,
        blockId,
        now,
      }).values(),
    );
    if (states.length === 0) return;
    const top =
      dom.getBoundingClientRect().top -
      editor.view.dom.getBoundingClientRect().top;

    return (
      <BlockPresence
        key={blockId}
        states={states}
        className="pointer-events-none absolute -left-9 z-10 flex flex-col -space-y-2 lg:-left-16"
        style={{ top }}
      />
    );
  });
}
