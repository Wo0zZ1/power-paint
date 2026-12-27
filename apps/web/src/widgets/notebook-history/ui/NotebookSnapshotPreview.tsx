import { EditorContent, useEditor } from "@tiptap/react";
import { yXmlFragmentToProsemirrorJSON } from "@tiptap/y-tiptap";
import { useMemo } from "react";
import { applyUpdate, Doc } from "yjs";

import {
  NotebookFile,
  NotebookImage,
} from "@/entities/notebook-page/model/attachmentNodes";
import { notebookContentExtensions } from "@/entities/notebook-page/model/contentExtensions";

const extensions = notebookContentExtensions(
  undefined,
  [NotebookImage, NotebookFile].map((node) =>
    node.extend({
      renderHTML: ({ node }) => [
        "p",
        { class: "text-muted-foreground" },
        String(node.attrs.name),
      ],
    }),
  ),
);

function readSnapshot(state: string) {
  const snapshot = new Doc();
  try {
    applyUpdate(
      snapshot,
      Uint8Array.from(atob(state), (byte) => byte.charCodeAt(0)),
    );
    return yXmlFragmentToProsemirrorJSON(snapshot.getXmlFragment("content"));
  } catch {
    return null;
  } finally {
    snapshot.destroy();
  }
}

export function NotebookSnapshotPreview({
  state,
  label,
}: {
  state: string;
  label: string;
}) {
  const content = useMemo(() => readSnapshot(state), [state]);
  const editor = useEditor(
    {
      immediatelyRender: false,
      editable: false,
      content,
      extensions,
      editorProps: {
        attributes: {
          role: "document",
          "aria-label": label,
          class: "space-y-1 [&_table]:border-collapse [&_td]:border [&_td]:p-2",
        },
      },
    },
    [content, label],
  );

  return (
    content && (
      <EditorContent editor={editor} className="mb-3 rounded-md border p-3" />
    )
  );
}
