import type { NodeViewProps } from "@tiptap/react";

import { MathView } from "./MathView";

export function BlockMathView({
  node,
  editor,
  updateAttributes,
}: NodeViewProps) {
  return (
    <MathView
      inline={false}
      latex={node.attrs.latex as string}
      editable={editor.isEditable}
      onChange={(latex) => updateAttributes({ latex })}
    />
  );
}
