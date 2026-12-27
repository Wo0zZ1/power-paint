"use client";

import type { MathfieldElement } from "mathlive";
import { useEffect, useRef } from "react";

export const useMathField = ({
  latex,
  onChange,
}: {
  latex: string;
  onChange: (latex: string) => void;
}) => {
  const fieldRef = useRef<MathfieldElement>(null);
  const onChangeRef = useRef(onChange);

  useEffect(() => {
    onChangeRef.current = onChange;
  }, [onChange]);

  useEffect(() => {
    const field = fieldRef.current;
    if (!field) return;

    field.value = latex;
    field.mathVirtualKeyboardPolicy = "auto";

    const handleInput = () => onChangeRef.current(field.value);
    field.addEventListener("input", handleInput);
    return () => field.removeEventListener("input", handleInput);
  }, []);

  useEffect(() => {
    const field = fieldRef.current;
    if (!field || field.value === latex || field.matches(":focus")) return;
    field.value = latex;
  }, [latex]);

  return fieldRef;
};
