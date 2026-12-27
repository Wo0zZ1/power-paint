import type { NodeViewProps } from "@tiptap/react";

import { MathView } from "./MathView";

export function InlineMathView({
  node,
  editor,
  updateAttributes,
}: NodeViewProps) {
  return (
    <MathView
      inline
      latex={node.attrs.latex as string}
      editable={editor.isEditable}
      onChange={(latex) => updateAttributes({ latex })}
    />
  );
}
