import { Presentation } from "lucide-react";
import { getTranslations } from "next-intl/server";

import { ContentState } from "@/shared/ui";
import { GoBackButton } from "@/shared/ui/goBackButton";

export default async function NotFoundPage() {
  const t = await getTranslations("board.notFound");

  return (
    <ContentState
      layout="page"
      icon={<Presentation />}
      title={t("title")}
      description={t("description")}
    >
      <GoBackButton variant="outline" />
    </ContentState>
  );
}
