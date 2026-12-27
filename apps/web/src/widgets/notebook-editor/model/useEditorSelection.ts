import type { Editor } from "@tiptap/core";
import { TextSelection } from "@tiptap/pm/state";
import { useEffect, useState } from "react";

import type { PageHeading } from "../ui/PageOutline";
import type { ToolbarPoint } from "../ui/SelectionToolbar";

export function useEditorSelection(editor: Editor | null) {
  const [headings, setHeadings] = useState<PageHeading[]>([]);
  const [point, setPoint] = useState<ToolbarPoint | null>(null);
  const [tablePoint, setTablePoint] = useState<ToolbarPoint | null>(null);
  const [blockTop, setBlockTop] = useState(0);
  useEffect(() => {
    if (!editor) return;
    const outline = () => {
      const next: PageHeading[] = [];
      editor.state.doc.descendants((node, position) => {
        if (node.type.name === "heading" && node.textContent.trim())
          next.push({ position, title: node.textContent });
      });
      setHeadings(next);
    };
    const update = () => {
      if (editor.isDestroyed) return;
      const sel = editor.state.selection;
      const dom = editor.view.nodeDOM(
        sel.$from.depth ? sel.$from.before(1) : sel.from,
      );
      const bounds =
        dom instanceof HTMLElement && editor.isActive("table")
          ? dom.getBoundingClientRect()
          : null;
      setTablePoint(
        bounds && bounds.bottom > 0 && bounds.top < window.innerHeight
          ? { left: bounds.right - 42, top: Math.max(46, bounds.top) }
          : null,
      );
      if (dom instanceof HTMLElement)
        setBlockTop(
          dom.getBoundingClientRect().top -
            editor.view.dom.getBoundingClientRect().top,
        );
      if (sel.empty || !(sel instanceof TextSelection)) {
        setPoint(null);
        return;
      }
      const rect = editor.view.coordsAtPos(sel.from);
      setPoint({ left: rect.left, top: rect.top });
    };
    outline();
    update();
    editor.on("update", outline);
    editor.on("transaction", update);
    window.addEventListener("scroll", update, true);
    window.addEventListener("resize", update);
    return () => {
      editor.off("update", outline);
      editor.off("transaction", update);
      window.removeEventListener("scroll", update, true);
      window.removeEventListener("resize", update);
    };
  }, [editor]);
  return { headings, point, tablePoint, blockTop };
}
