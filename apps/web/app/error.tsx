"use client";

import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useCallback, useTransition } from "react";

import { RetryState } from "@/shared/ui";

export default function ErrorPage({ reset }: { reset: () => void }) {
  const t = useTranslations("errors.unavailable");
  const router = useRouter();
  const [isRetrying, startTransition] = useTransition();

  // reset перерисовывает только клиентскую часть, а упал серверный рендер:
  // без refresh повтор показал бы ту же ошибку из кэша.
  const handleRetry = useCallback(
    () =>
      startTransition(() => {
        router.refresh();
        reset();
      }),
    [router, reset],
  );

  return (
    <RetryState
      layout="page"
      title={t("title")}
      description={t("description")}
      busy={isRetrying}
      onRetry={handleRetry}
      label={t("retry")}
    />
  );
}
