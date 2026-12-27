"use client";

import "mathlive";

import { useMathField } from "../model/math/useMathField";

export default function MathField({
  latex,
  label,
  onChange,
}: {
  latex: string;
  label: string;
  onChange: (latex: string) => void;
}) {
  const fieldRef = useMathField({ latex, onChange });

  return <math-field ref={fieldRef} aria-label={label} />;
}
