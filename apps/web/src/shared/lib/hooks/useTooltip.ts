"use client";

import { useState, useRef, useCallback, useEffect } from "react";

import { TOOLTIP_DELAY } from "@/shared/constants/ui";

export const useTooltip = (delay: number = TOOLTIP_DELAY) => {
  const [tooltipOpen, setTooltipOpen] = useState<boolean>(false);
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearTooltipTimer = useCallback(() => {
    if (timeoutRef.current) clearTimeout(timeoutRef.current);
    timeoutRef.current = null;
  }, []);

  const handleMouseEnter = useCallback(() => {
    clearTooltipTimer();
    timeoutRef.current = setTimeout(() => {
      timeoutRef.current = null;
      setTooltipOpen(true);
    }, delay);
  }, [clearTooltipTimer, delay]);

  const handleMouseLeave = useCallback(() => {
    clearTooltipTimer();
    setTooltipOpen(false);
  }, [clearTooltipTimer]);

  useEffect(() => clearTooltipTimer, [clearTooltipTimer]);

  return { tooltipOpen, handleMouseEnter, handleMouseLeave };
};
