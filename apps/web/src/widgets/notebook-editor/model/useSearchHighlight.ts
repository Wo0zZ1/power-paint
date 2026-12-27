import type { Editor } from "@tiptap/core";
import {
  relativePositionToAbsolutePosition,
  ySyncPluginKey,
} from "@tiptap/y-tiptap";
import { useEffect } from "react";
import { decodeRelativePosition } from "yjs";

import type { PageMatch } from "@/entities/notebook-page";

export function useSearchHighlight(editor: Editor | null, hit?: PageMatch) {
  useEffect(() => {
    if (!editor || !hit) return;
    const style = document.createElement("style");
    style.dataset.notebookHighlight = "true";
    style.textContent =
      "::highlight(notebook-other) { background-color: var(--accent); color: var(--accent-foreground); } ::highlight(notebook-match) { background-color: var(--primary); color: var(--primary-foreground); }";
    document.head.appendChild(style);
    const frame = requestAnimationFrame(() => {
      if (editor.isDestroyed) return;
      const binding = ySyncPluginKey.getState(editor.state)?.binding;
      if (!binding) return;
      const rangeFor = (hit: PageMatch) => {
        const bytes = Uint8Array.from(
          atob(hit.anchor.replaceAll("-", "+").replaceAll("_", "/")),
          (x) => x.charCodeAt(0),
        );
        const pos = relativePositionToAbsolutePosition(
          binding.doc,
          binding.type,
          decodeRelativePosition(bytes),
          binding.mapping,
        );
        if (pos === null) return;
        const end = pos + hit.match.length;
        if (
          end > editor.state.doc.content.size ||
          editor.state.doc.textBetween(pos, end) !== hit.match
        )
          return;
        const startPoint = editor.view.domAtPos(pos);
        const endPoint = editor.view.domAtPos(end);
        const range = new Range();
        range.setStart(startPoint.node, startPoint.offset);
        range.setEnd(endPoint.node, endPoint.offset);
        return range;
      };
      const range = rangeFor(hit);
      if (!range) return;
      const others = hit.related
        ?.map(rangeFor)
        .filter((other): other is Range => !!other);
      if (CSS.highlights && others?.length)
        CSS.highlights.set("notebook-other", new Highlight(...others));
      if (CSS.highlights)
        CSS.highlights.set("notebook-match", new Highlight(range));
      const bounds = range.getBoundingClientRect();
      window.scrollBy({ top: bounds.top - window.innerHeight / 2 });
    });
    const clear = () => {
      CSS.highlights?.delete("notebook-match");
      CSS.highlights?.delete("notebook-other");
    };
    editor.on("update", clear);
    editor.on("focus", clear);
    return () => {
      cancelAnimationFrame(frame);
      editor.off("update", clear);
      editor.off("focus", clear);
      clear();
      style.remove();
    };
  }, [editor, hit]);
}
