import type { NodeViewProps } from "@tiptap/react";
import { NodeViewWrapper } from "@tiptap/react";

import { AttachmentView } from "./AttachmentView";

export function AttachmentNodeView({
  node,
  kind,
}: NodeViewProps & { kind: "image" | "file" }) {
  return (
    <NodeViewWrapper contentEditable={false} className="my-3">
      <AttachmentView
        kind={kind}
        attachmentId={node.attrs.attachmentId as string}
        pageId={node.attrs.pageId as string}
        name={node.attrs.name as string}
      />
    </NodeViewWrapper>
  );
}
