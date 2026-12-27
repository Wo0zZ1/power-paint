import type { Editor } from "@tiptap/core";

import { resolveScrolledBlock } from "@/shared/lib/collaboration/activeBlock";

export const getEditorBlocks = (editor: Editor) => {
  const blocks: {
    id: string;
    dom: HTMLElement;
    top: number;
    bottom: number;
    hidden: boolean;
    service: boolean;
  }[] = [];

  editor.state.doc.forEach((_node, offset) => {
    const dom = editor.view.nodeDOM(offset);
    if (!(dom instanceof HTMLElement)) return;
    const rect = dom.getBoundingClientRect();
    const style = getComputedStyle(dom);
    blocks.push({
      id: String(offset),
      dom,
      top: rect.top,
      bottom: rect.bottom,
      hidden: style.display === "none" || style.visibility === "hidden",
      service: dom.hasAttribute("data-service"),
    });
  });

  return blocks;
};

export const getSelectedBlockId = (editor: Editor) => {
  const { $from } = editor.state.selection;
  return String($from.depth ? $from.before(1) : 0);
};

export const getPointBlockId = (editor: Editor, target: EventTarget | null) => {
  if (!(target instanceof Node)) return null;
  return (
    getEditorBlocks(editor).find((block) => block.dom.contains(target))?.id ??
    null
  );
};

export const getScrolledBlockId = (editor: Editor) => {
  const rect = editor.view.dom.getBoundingClientRect();
  const top = Math.max(0, rect.top);
  const bottom = Math.min(window.innerHeight, rect.bottom);
  if (bottom < top) return null;
  const scrollLine = top + (bottom - top) / 3;
  const blocks = getEditorBlocks(editor).filter(
    (block) => block.bottom >= top && block.top <= bottom,
  );
  return resolveScrolledBlock({ blocks, scrollLine });
};
