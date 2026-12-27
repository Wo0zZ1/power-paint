import type { Editor } from "@tiptap/core";
import {
  Bold,
  Italic,
  Strikethrough,
  Underline,
  Link as LinkIcon,
  Sigma,
  MessageCircle,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";

import { Button } from "@/shared/ui/button";
import { Popover, PopoverTrigger, PopoverContent } from "@/shared/ui/popover";

import { ResourceLinkForm } from "./ResourceLinks";
import { TableMenu } from "./TableMenu";

export interface ToolbarPoint {
  top: number;
  left: number;
}
export function SelectionToolbar({
  editor,
  selection,
  tablePoint,
  inset,
  editable,
  onComment,
}: {
  editor: Editor;
  tablePoint?: ToolbarPoint | null;
  selection: ToolbarPoint | null;
  inset: number | null;
  editable: boolean;
  onComment?: () => void;
}) {
  const t = useTranslations("notebook.editor");
  const [link, setLink] = useState<string | null>(null);
  const origin = selection ?? tablePoint;
  if (!editable || !origin) return null;
  return (
    <div
      role="toolbar"
      aria-label={t(selection ? "format" : "tableMenu")}
      className="fixed z-30 flex max-w-full items-center rounded-md border bg-popover px-1 shadow-md"
      style={
        inset === null
          ? {
              top: Math.max(0, origin.top - 42),
              left: Math.max(
                0,
                Math.min(
                  origin.left,
                  window.innerWidth - (selection ? 272 : 42),
                ),
              ),
            }
          : { bottom: inset, left: 0, right: 0, justifyContent: "center" }
      }
    >
      {tablePoint && <TableMenu editor={editor} />}
      {selection && (
        <>
          {(
            [
              ["bold", Bold],
              ["italic", Italic],
              ["underline", Underline],
              ["strike", Strikethrough],
            ] as const
          ).map(([mark, Icon]) => (
            <Button
              key={mark}
              variant="ghost"
              size="icon-sm"
              aria-label={t(mark)}
              aria-pressed={editor.isActive(mark)}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => editor.chain().focus().toggleMark(mark).run()}
            >
              <Icon />
            </Button>
          ))}
          <Popover
            open={link !== null}
            onOpenChange={(open) =>
              setLink(open ? (editor.getAttributes("link").href ?? "") : null)
            }
          >
            <PopoverTrigger asChild>
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label={t("link")}
                onMouseDown={(e) => e.preventDefault()}
              >
                <LinkIcon />
              </Button>
            </PopoverTrigger>
            <PopoverContent
              side={inset === null ? "bottom" : "top"}
              collisionPadding={8}
              className="w-[min(23rem,calc(100vw-1rem))]"
              onCloseAutoFocus={(event) => event.preventDefault()}
            >
              {link !== null && (
                <ResourceLinkForm
                  initial={link}
                  save={(href) => {
                    const chain = editor
                      .chain()
                      .focus()
                      .extendMarkRange("link");
                    if (href) chain.setLink({ href }).run();
                    else chain.unsetLink().run();
                    setLink(null);
                  }}
                />
              )}
            </PopoverContent>
          </Popover>
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={t("inlineMath")}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() =>
              editor
                .chain()
                .focus()
                .insertInlineMath({
                  latex: editor.state.doc.textBetween(
                    editor.state.selection.from,
                    editor.state.selection.to,
                  ),
                })
                .run()
            }
          >
            <Sigma />
          </Button>
          {onComment && (
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label={t("comment")}
              onMouseDown={(event) => event.preventDefault()}
              onClick={onComment}
            >
              <MessageCircle />
            </Button>
          )}
        </>
      )}
    </div>
  );
}
