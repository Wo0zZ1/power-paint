"use client";

import { History } from "lucide-react";
import { useTranslations } from "next-intl";

import { Button } from "@/shared/ui";

export function HistoryButton({ onClick }: { onClick: () => void }) {
  const t = useTranslations();
  return (
    <Button
      type="button"
      variant="ghost"
      size="icon-lg"
      className="size-11"
      aria-label={t("history")}
      onClick={onClick}
    >
      <History aria-hidden="true" />
    </Button>
  );
}
