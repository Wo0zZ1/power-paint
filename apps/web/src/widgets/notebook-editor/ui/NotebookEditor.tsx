"use client";

import type { AccessRole, NotebookPage } from "@power-paint/contracts";
import { useTranslations } from "next-intl";
import { useMemo } from "react";

import { useAwarenessUser } from "@/shared/lib/collaboration/useAwarenessUser";
import { useProviderAwareness } from "@/shared/lib/collaboration/useProviderAwareness";
import { cn } from "@/shared/lib/utils";

import type { PageMatch } from "@/entities/notebook-page";

import { useNotebookProvider } from "../model/useNotebookProvider";

import { PageContent } from "./PageContent";
import type { MobileOutlineRequest } from "./PageOutline";

interface NotebookEditorProps {
  wide?: boolean;
  match?: PageMatch;
  notebookId: string;
  notebookName?: string;
  page: NotebookPage;
  accessRole: AccessRole;
  actorId?: string | null;
  canConnect?: boolean;
  mobileOutline?: MobileOutlineRequest;
  actionsContainer?: HTMLElement | null;
  onOpenHistory?: (input: {
    currentText: string;
    revision: number;
    online: boolean;
  }) => void;
}

export function NotebookEditor({
  wide,
  match,
  notebookId,
  notebookName,
  page,
  accessRole,
  actorId,
  canConnect = true,
  mobileOutline,
  actionsContainer,
  onOpenHistory,
}: NotebookEditorProps) {
  const t = useTranslations();
  const awarenessUser = useAwarenessUser();
  const user = useMemo(
    () =>
      actorId === undefined || actorId === awarenessUser.id
        ? awarenessUser
        : { ...awarenessUser, id: actorId },
    [actorId, awarenessUser],
  );
  const room = useNotebookProvider(page.id, user, canConnect);
  const { states, clientId, now } = useProviderAwareness(room?.provider);
  const canEdit = ["EDITOR", "ADMIN", "OWNER"].includes(accessRole);
  const status = room?.status ?? "connecting";

  return (
    <main
      aria-label={t("notebook.editor.content")}
      data-page-id={page.id}
      className="relative min-h-0 flex-1"
    >
      {room && room.status !== "denied" && (
        <PageContent
          wide={wide}
          match={match}
          key={page.id}
          document={room.provider.document}
          provider={room.provider}
          awareness={states}
          clientId={clientId}
          now={now}
          notebookId={notebookId}
          notebookName={notebookName}
          pageId={page.id}
          canEdit={canEdit}
          user={user}
          online={room.status === "synced"}
          revision={page.revision}
          mobileOutline={mobileOutline}
          onOpenHistory={onOpenHistory}
          actionsContainer={actionsContainer}
          title={page.title}
        />
      )}
      <p
        role="status"
        className="fixed right-4 bottom-3 flex items-center gap-1.5 bg-background px-2 py-1 text-xs text-muted-foreground"
      >
        <span
          aria-hidden="true"
          className={cn("size-1.5 rounded-full bg-muted-foreground/50", {
            "bg-foreground/70": status === "synced",
            "bg-destructive": status === "denied",
          })}
        />
        {t(`notebook.editor.${status}`)}
      </p>
    </main>
  );
}
