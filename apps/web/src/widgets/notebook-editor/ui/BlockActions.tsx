import type { Editor } from "@tiptap/core";
import { GripVertical } from "lucide-react";
import { useTranslations } from "next-intl";
import { useRef, useState } from "react";

import { Button } from "@/shared/ui/button";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
} from "@/shared/ui/dropdown-menu";

import { blockActions, changeBlock } from "../model/blockActions";

export function BlockActions({ editor }: { editor: Editor }) {
  const t = useTranslations("notebook.editor");
  const [open, setOpen] = useState(false);
  const drag = useRef<{
    state: typeof editor.state;
    pointer: number;
    x: number;
    y: number;
  } | null>(null);
  const moved = useRef(false);
  const [line, setLine] = useState<{
    left: number;
    top: number;
    width: number;
  }>();
  function target(x: number, y: number) {
    const root = editor.view.dom;
    const bounds = root.getBoundingClientRect();
    if (
      x < bounds.left ||
      x > bounds.right ||
      y < bounds.top ||
      y > bounds.bottom
    )
      return;
    const hit = editor.view.posAtCoords({ left: x, top: y });
    if (!hit) return;
    const index = Math.min(
      editor.state.doc.resolve(hit.pos).index(0),
      editor.state.doc.childCount - 1,
    );
    const row = root.children[index]?.getBoundingClientRect();
    if (!row || index === editor.state.selection.$from.index(0)) return;
    return {
      index,
      left: bounds.left,
      width: bounds.width,
      top: index < editor.state.selection.$from.index(0) ? row.top : row.bottom,
    };
  }
  function clear() {
    drag.current = null;
    setLine(undefined);
  }
  const chain = () => editor.chain().focus().clearNodes();
  const convert = {
    paragraph: () => chain().setParagraph().run(),
    heading: () => chain().setHeading({ level: 2 }).run(),
    heading3: () => chain().setHeading({ level: 3 }).run(),
    quote: () => chain().toggleBlockquote().run(),
    bulletList: () => chain().toggleBulletList().run(),
    orderedList: () => chain().toggleOrderedList().run(),
    taskList: () => chain().toggleTaskList().run(),
    codeBlock: () => chain().setCodeBlock().run(),
  };
  return (
    <DropdownMenu modal={false} open={open} onOpenChange={setOpen}>
      {line && (
        <div
          aria-hidden
          className="pointer-events-none fixed z-30 h-0.5 bg-primary"
          style={{ left: line.left, top: line.top, width: line.width }}
        />
      )}
      <DropdownMenuTrigger asChild>
        <Button
          size="icon-sm"
          variant="ghost"
          aria-label={t("blockActions")}
          className="cursor-grab active:cursor-grabbing"
          onPointerDown={(e) => {
            if (e.button !== 0) return;
            e.preventDefault();
            moved.current = false;
            if (e.pointerType !== "mouse") return;
            e.currentTarget.setPointerCapture(e.pointerId);
            drag.current = {
              state: editor.state,
              pointer: e.pointerId,
              x: e.clientX,
              y: e.clientY,
            };
          }}
          onPointerMove={(e) => {
            const start = drag.current;
            if (!start || start.pointer !== e.pointerId) return;
            if (Math.hypot(e.clientX - start.x, e.clientY - start.y) < 5)
              return;
            moved.current = true;
            setLine(target(e.clientX, e.clientY));
          }}
          onPointerUp={(e) => {
            const start = drag.current;
            clear();
            if (
              !moved.current ||
              !start ||
              start.pointer !== e.pointerId ||
              start.state.doc !== editor.state.doc ||
              !start.state.selection.eq(editor.state.selection)
            )
              return;
            const dest = target(e.clientX, e.clientY);
            if (dest) changeBlock(editor, dest.index);
          }}
          onLostPointerCapture={clear}
          onClick={(e) => {
            if (!e.detail || !moved.current) setOpen(!open);
          }}
        >
          <GripVertical />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        className="data-[state=closed]:animate-none"
        align="start"
        onCloseAutoFocus={(e) => {
          e.preventDefault();
          if (!editor.isDestroyed && document.activeElement === document.body)
            editor.view.focus();
        }}
      >
        {blockActions.map((action) => (
          <DropdownMenuItem
            key={action}
            disabled={
              action === "upBlock"
                ? editor.state.selection.$from.index(0) === 0
                : action === "downBlock" &&
                  editor.state.selection.$from.index(0) >=
                    editor.state.doc.childCount - 1
            }
            onSelect={() => {
              changeBlock(editor, action);
            }}
          >
            {t(action)}
          </DropdownMenuItem>
        ))}
        {editor.state.selection.$from.depth === 1 &&
          editor.state.selection.$from.sameParent(editor.state.selection.$to) &&
          editor.state.selection.$from.parent.isTextblock && (
            <>
              <DropdownMenuLabel>{t("transform")}</DropdownMenuLabel>
              {Object.entries(convert).map(([name, run]) => (
                <DropdownMenuItem
                  key={name}
                  onSelect={() => {
                    run();
                  }}
                >
                  {t(name)}
                </DropdownMenuItem>
              ))}
            </>
          )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
