"use client";

import { useMemo } from "react";

import { useTheme } from "@/shared/lib/theme";
import { invertColor } from "@/shared/lib/utils";

export function useInvertableColor(color: string, invertable: boolean = true) {
  const { resolvedTheme } = useTheme();

  const activeColor = useMemo(() => {
    try {
      return invertable && resolvedTheme === "dark"
        ? invertColor(color)
        : color;
    } catch (error) {
      console.error(`Failed to invert color [${color}]:`, error);
      return color;
    }
  }, [resolvedTheme, color, invertable]);

  return { activeColor };
}
