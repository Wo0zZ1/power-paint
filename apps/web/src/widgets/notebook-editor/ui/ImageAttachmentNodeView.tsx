import type { NodeViewProps } from "@tiptap/react";

import { AttachmentNodeView } from "./AttachmentNodeView";

export function ImageAttachmentNodeView(props: NodeViewProps) {
  return <AttachmentNodeView {...props} kind="image" />;
}
