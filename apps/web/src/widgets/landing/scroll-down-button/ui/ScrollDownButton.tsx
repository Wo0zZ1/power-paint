"use client";

import { ChevronDown } from "lucide-react";
import * as motion from "motion/react-client";
import { useTranslations } from "next-intl";

import { Button } from "@/shared/ui/button";

export function ScrollDownButton() {
  const t = useTranslations("Landing.feature_cards");
  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ delay: 0.8 }}
    >
      <Button
        variant="ghost"
        size="icon"
        aria-label={t("collaborative_editing")}
        className="mt-6 size-11 rounded-full"
        onClick={() =>
          document.getElementById("showcase")?.scrollIntoView({
            behavior: window.matchMedia("(prefers-reduced-motion: reduce)")
              .matches
              ? "instant"
              : "smooth",
          })
        }
      >
        <ChevronDown className="size-7 motion-safe:animate-bounce" />
      </Button>
    </motion.div>
  );
}
