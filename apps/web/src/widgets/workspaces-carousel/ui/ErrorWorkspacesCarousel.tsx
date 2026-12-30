"use client";

import { CircleAlert } from "lucide-react";
import { useTranslations } from "next-intl";

import { ContentState } from "@/shared/ui";

export function ErrorWorkspacesCarousel() {
  const t = useTranslations();
  return (
    <ContentState
      layout="row"
      error
      icon={<CircleAlert />}
      title={t("errors.unknown_error")}
    />
  );
}
