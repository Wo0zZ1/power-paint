import type { AnyExtension } from "@tiptap/core";
import { Collaboration } from "@tiptap/extension-collaboration";
import type { Doc } from "yjs";

import { notebookContentExtensions } from "@/entities/notebook-page/model/contentExtensions";

export function notebookExtensions(
  document: Doc,
  math?: Parameters<typeof notebookContentExtensions>[0],
  attachments: AnyExtension[] = [],
) {
  return [
    ...notebookContentExtensions(math, attachments),
    Collaboration.configure({ document, field: "content" }),
  ];
}
