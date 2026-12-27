"use client";

import { MessageCircle } from "lucide-react";
import { useTranslations } from "next-intl";

import { Button } from "@/shared/ui";

export function CommentButton({ onClick }: { onClick: () => void }) {
  const t = useTranslations();
  return (
    <Button
      type="button"
      variant="ghost"
      size="icon"
      className="size-9 text-muted-foreground hover:text-foreground"
      aria-label={t("comments")}
      onClick={onClick}
    >
      <MessageCircle aria-hidden="true" />
    </Button>
  );
}
