"use client";

import { History } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";

import {
  Button,
  ContentState,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  LoadingState,
  RetryState,
} from "@/shared/ui";

import { useWorkspaceActivity } from "../model/queries";
import type { Workspace } from "../model/types";

export function canViewActivity(
  workspace: Pick<Workspace, "type" | "ownerId"> & {
    members: { userId: string }[];
  },
  actorId?: string,
) {
  return (
    !!actorId &&
    workspace.type === "team" &&
    (workspace.ownerId === actorId ||
      workspace.members.some((member) => member.userId === actorId))
  );
}

interface Props {
  workspace: Pick<Workspace, "id" | "name">;
  actorId: string;
  onClose: () => void;
}

export function WorkspaceActivity({ workspace, actorId, onClose }: Props) {
  const t = useTranslations();
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent
        className="max-h-[90dvh] grid-rows-[auto_minmax(0,1fr)] sm:max-w-lg"
        SRCloseText={t("library.close")}
      >
        <DialogHeader className="min-w-0 gap-1 pr-8">
          <DialogTitle>{t("workspace.activity.title")}</DialogTitle>
          <DialogDescription className="break-words">
            {t("workspace.activity.period", { name: workspace.name })}
          </DialogDescription>
        </DialogHeader>
        <div className="min-w-0 overflow-y-auto">
          <ActivityList workspaceId={workspace.id} actorId={actorId} />
        </div>
      </DialogContent>
    </Dialog>
  );
}

function ActivityList({
  workspaceId,
  actorId,
}: {
  workspaceId: string;
  actorId: string;
}) {
  const t = useTranslations();
  const format = useFormatter();
  const query = useWorkspaceActivity(workspaceId, actorId);
  if (query.isPending) return <LoadingState label={t("materials.loading")} />;
  if (query.error?.message === "WORKSPACE_ACTIVITY_FORBIDDEN")
    return (
      <ContentState
        layout="panel"
        icon={<History />}
        title={t("workspace.activity.denied")}
        error
      />
    );
  const failure = query.isError && (
    <RetryState
      layout={query.isFetchNextPageError ? "row" : "panel"}
      title={t("errors.unknown_error")}
      label={t("materials.retry")}
      busy={query.isFetching}
      onRetry={() => {
        if (query.isFetchNextPageError) void query.fetchNextPage();
        else void query.refetch();
      }}
    />
  );
  if (query.isError && !query.isFetchNextPageError) return failure;
  const items = query.data?.pages.flatMap((page) => page.items) ?? [];
  if (!items.length)
    return (
      <ContentState
        layout="panel"
        icon={<History />}
        title={t("workspace.activity.empty")}
      />
    );

  return (
    <>
      <ol className="divide-y">
        {items.map(({ id, actor, kind, createdAt }) => (
          <li
            key={id}
            className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 py-3"
          >
            <div className="min-w-0 space-y-0.5">
              <p className="break-words text-sm font-medium">
                {actor?.name ?? t("workspace.activity.unknown")}
              </p>
              <p className="text-sm text-muted-foreground">
                {t(`workspace.activity.${kind}`)}
              </p>
            </div>
            <time
              dateTime={createdAt}
              className="text-xs text-muted-foreground"
            >
              {format.dateTime(new Date(createdAt), {
                dateStyle: "medium",
                timeStyle: "short",
              })}
            </time>
          </li>
        ))}
      </ol>
      {failure ||
        (query.hasNextPage && (
          <Button
            variant="outline"
            className="mt-2 w-full"
            disabled={query.isFetching}
            onClick={() => void query.fetchNextPage()}
          >
            {t("workspace.load_more")}
          </Button>
        ))}
    </>
  );
}
