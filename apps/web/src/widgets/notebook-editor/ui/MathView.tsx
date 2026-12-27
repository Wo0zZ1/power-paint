"use client";

import { NodeViewWrapper } from "@tiptap/react";
import katex from "katex";
import { useTranslations } from "next-intl";
import { lazy, Suspense, useMemo } from "react";

const MathField = lazy(() => import("./MathField"));

export function MathView({
  latex,
  editable,
  inline,
  onChange,
}: {
  latex: string;
  editable: boolean;
  inline: boolean;
  onChange: (latex: string) => void;
}) {
  const t = useTranslations();
  const label = t("notebook.editor.formula");
  const html = useMemo(
    () =>
      katex.renderToString(latex, {
        displayMode: !inline,
        throwOnError: false,
      }),
    [inline, latex],
  );
  const readOnly = (
    <span
      role="math"
      aria-label={label}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );

  return (
    <NodeViewWrapper
      as={inline ? "span" : "div"}
      className={inline ? "inline-block" : "my-3"}
      contentEditable={false}
    >
      {editable ? (
        <Suspense fallback={<span>{latex}</span>}>
          <MathField latex={latex} label={label} onChange={onChange} />
        </Suspense>
      ) : (
        readOnly
      )}
    </NodeViewWrapper>
  );
}
