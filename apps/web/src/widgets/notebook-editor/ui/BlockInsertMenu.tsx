import type { Attachment } from "@power-paint/contracts";
import type { Editor } from "@tiptap/core";
import { Plus } from "lucide-react";
import { useTranslations } from "next-intl";
import { useRef } from "react";

import { useOnlineStatus } from "@/shared/lib/hooks";
import { Button } from "@/shared/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/shared/ui/dropdown-menu";

import { useUploadNotebookFile } from "@/features/upload-notebook-file/model/useUploadNotebookFile";

import { BlockActions } from "./BlockActions";

const INSERT_ACTIONS = [
  "paragraph",
  "heading",
  "bulletList",
  "orderedList",
  "taskList",
  "quote",
  "divider",
  "table",
  "codeBlock",
  "inlineMath",
  "blockMath",
  "image",
  "file",
] as const;

export function BlockInsertMenu({
  editor,
  pageId,
  open,
  setOpen,
  top,
}: {
  editor: Editor;
  pageId: string;
  open: boolean;
  setOpen(value: boolean): void;
  top: number;
}) {
  const t = useTranslations("notebook.editor");
  const inputRef = useRef<HTMLInputElement>(null);
  const online = useOnlineStatus();
  const { upload, retry, isUploading, error } = useUploadNotebookFile(pageId);
  const chain = () => editor.chain();

  const insert = (result?: { attachment: Attachment; url: string }) => {
    if (!result) {
      setOpen(true);
      return;
    }
    const { attachment } = result;
    const isImage = attachment.mimeType.startsWith("image/");
    chain()
      .insertContent({
        type: isImage ? "notebookImage" : "notebookFile",
        attrs: {
          attachmentId: attachment.id,
          pageId,
          name: attachment.name,
        },
      })
      .run();
  };

  const actions = {
    paragraph: () => chain().setParagraph().run(),
    heading: () => chain().toggleHeading({ level: 2 }).run(),
    bulletList: () => chain().toggleBulletList().run(),
    orderedList: () => chain().toggleOrderedList().run(),
    taskList: () => chain().toggleTaskList().run(),
    quote: () => chain().toggleBlockquote().run(),
    divider: () => chain().setHorizontalRule().run(),
    table: () => chain().insertTable({ rows: 3, cols: 3 }).run(),
    codeBlock: () => chain().toggleCodeBlock().run(),
    inlineMath: () => chain().insertInlineMath({ latex: "x" }).run(),
    blockMath: () => chain().insertBlockMath({ latex: "x" }).run(),
    image: () => {
      inputRef.current?.setAttribute("accept", "image/*");
      inputRef.current?.click();
    },
    file: () => {
      inputRef.current?.setAttribute("accept", "*/*");
      inputRef.current?.click();
    },
  };

  return (
    <div
      className="absolute -left-9 z-10 flex flex-col pointer-fine:opacity-0 group-hover/document:opacity-100 group-focus-within/document:opacity-100 has-[[data-state=open]]:opacity-100"
      style={{ top }}
    >
      <BlockActions editor={editor} />
      <DropdownMenu open={open} onOpenChange={setOpen} modal={false}>
        <DropdownMenuTrigger asChild>
          <Button size="icon-sm" variant="ghost" aria-label={t("insert")}>
            <Plus />
          </Button>
        </DropdownMenuTrigger>
        {open && (
          <DropdownMenuContent
            align="start"
            className="data-[state=closed]:animate-none"
            onCloseAutoFocus={(event) => {
              event.preventDefault();
              if (
                !editor.isDestroyed &&
                document.activeElement === document.body
              )
                editor.view.focus();
            }}
          >
            {INSERT_ACTIONS.map((key) => (
              <DropdownMenuItem
                key={key}
                disabled={
                  isUploading ||
                  ((key === "image" || key === "file") && !online)
                }
                onSelect={actions[key]}
              >
                {t(key)}
              </DropdownMenuItem>
            ))}
            {!online && (
              <DropdownMenuLabel>{t("offlineFiles")}</DropdownMenuLabel>
            )}
            {isUploading && (
              <DropdownMenuLabel>{t("uploading")}</DropdownMenuLabel>
            )}
            {error && (
              <>
                <DropdownMenuLabel>{t("uploadError")}</DropdownMenuLabel>
                <DropdownMenuItem onSelect={async () => insert(await retry())}>
                  {t("retryUpload")}
                </DropdownMenuItem>
              </>
            )}
          </DropdownMenuContent>
        )}
      </DropdownMenu>
      <input
        ref={inputRef}
        className="hidden"
        type="file"
        aria-label={t("uploadInput")}
        onChange={async (event) => {
          const file = event.target.files?.[0];
          if (file) insert(await upload(file));
          event.target.value = "";
        }}
      />
    </div>
  );
}
