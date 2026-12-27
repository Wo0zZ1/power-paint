import type { NodeViewProps } from "@tiptap/react";

import { AttachmentNodeView } from "./AttachmentNodeView";

export function FileAttachmentNodeView(props: NodeViewProps) {
  return <AttachmentNodeView {...props} kind="file" />;
}
