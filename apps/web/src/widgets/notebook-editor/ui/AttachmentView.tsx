"use client";

import { File as FileIcon } from "lucide-react";
import { useTranslations } from "next-intl";

import { Button, Skeleton } from "@/shared/ui";

import { useAttachmentUrlQuery } from "@/entities/notebook-page/model/queries";

interface AttachmentViewProps {
  kind: "image" | "file";
  attachmentId: string;
  pageId: string;
  name: string;
}

export function AttachmentView({
  kind,
  attachmentId,
  pageId,
  name,
}: AttachmentViewProps) {
  const t = useTranslations();
  const query = useAttachmentUrlQuery({ pageId, attachmentId });

  if (query.isPending)
    return (
      <Skeleton
        role="status"
        aria-label={t("loading")}
        className="h-16 w-full"
      />
    );
  if (query.isError || !query.data)
    return (
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={() => void query.refetch()}
      >
        {t("errors.unavailable.retry")}
      </Button>
    );

  if (kind === "image")
    return (
      <img
        src={query.data.url}
        alt={name}
        loading="lazy"
        className="max-h-[32rem] max-w-full rounded-md object-contain"
      />
    );

  return (
    <a
      href={query.data.url}
      download={name}
      aria-busy={query.isFetching}
      onClick={async (event) => {
        event.preventDefault();
        if (query.isFetching) return;
        const fresh = await query.refetch();
        if (!fresh.isSuccess) return;
        const link = document.createElement("a");
        link.href = fresh.data.url;
        link.download = name;
        link.click();
      }}
      className="inline-flex items-center gap-2 rounded-md border px-3 py-2 text-sm hover:bg-accent"
    >
      <FileIcon aria-hidden="true" />
      {name}
    </a>
  );
}
