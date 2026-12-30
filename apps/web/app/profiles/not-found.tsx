import { UserRound } from "lucide-react";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

import { ContentState } from "@/shared/ui";
import { GoBackButton } from "@/shared/ui/goBackButton";

export const metadata: Metadata = {
  title: "Profile not found",
  description: "The user you are looking for does not exist.",
};

export default async function NotFoundPage() {
  const t = await getTranslations("user_profile.notFound");

  return (
    <ContentState
      layout="page"
      icon={<UserRound />}
      title={t("title")}
      description={t("description")}
    >
      <GoBackButton variant="outline" />
    </ContentState>
  );
}
