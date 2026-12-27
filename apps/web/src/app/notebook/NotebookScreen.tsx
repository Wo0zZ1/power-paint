"use client";

import type { AccessRole } from "@power-paint/contracts";
import { Share, ArrowUp, ArrowDown, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useMemo, useRef, useState } from "react";

import { useLocalStorage } from "@/shared/lib/hooks/useLocalStorage";
import { useOnlineStatus } from "@/shared/lib/hooks/useOnlineStatus";
import { useWindowSize } from "@/shared/lib/hooks/useWindowSize";
import { useSession } from "@/shared/session";
import { useOfflineActor } from "@/shared/session/offlineActor";
import {
  Button,
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
  Spinner,
} from "@/shared/ui";

import { useGetNotebookQuery } from "@/entities/notebook";
import type { PageMatch } from "@/entities/notebook-page";
import { RecordOpen } from "@/entities/resource/ui/RecordOpen";

import { ExportNotebookPdf } from "@/features/export-notebook";
import { NotebookActionDialog } from "@/features/manage-notebook/NotebookActionDialog";

import { PersonalNavigation } from "@/widgets/dashboard/ui/PersonalNavigation";
import { NotebookEditor } from "@/widgets/notebook-editor";
import { HistoryPanel } from "@/widgets/notebook-history";
import {
  PageSettings,
  pageTree,
  PageSwitcher,
  DeletedPages,
  useNotebookPages,
} from "@/widgets/notebook-navigation";

import { prepareOfflineNotebook } from "./prepareOfflineNotebook";
import { RecoverMissingPages } from "./RecoverMissingPages";

const editableRoles: AccessRole[] = ["OWNER", "ADMIN", "EDITOR"];

export function NotebookScreen({ notebookId }: { notebookId: string }) {
  const t = useTranslations();
  const { user } = useSession();
  const cachedActor = useOfflineActor();
  const online = useOnlineStatus();
  const loadedOfflineShell = useRef(false);
  const actorId = online ? (user?.id ?? null) : cachedActor;
  const notebookQuery = useGetNotebookQuery({ notebookId, actorId });
  const freshNotebook = notebookQuery.isError ? undefined : notebookQuery.data;
  const {
    pages,
    currentPage,
    isCurrentPageAcknowledged,
    isPending,
    isError,
    refetch,
    isCreatingPage,
    selectPage,
    createPage,
    cachedNotebook,
    missingPages,
    syncError,
  } = useNotebookPages(
    notebookId,
    actorId,
    freshNotebook,
    Boolean(freshNotebook && editableRoles.includes(freshNotebook.accessRole)),
  );
  const [createError, setCreateError] = useState(false);
  const [results, setResults] = useState<PageMatch[]>([]);
  const [match, setMatch] = useState<PageMatch>();
  const [shareTab, setShareTab] = useState<"share" | "export">();
  const [editorActions, setEditorActions] = useState<HTMLDivElement | null>(
    null,
  );
  const [settingsId, setSettingsId] = useState<string | null>(null);
  const { width } = useWindowSize();
  const compact = width > 0 && width < 1024;
  const [outline, setOutline] = useState<{
    pageId: string;
    trigger: HTMLButtonElement;
  } | null>(null);
  const [history, setHistory] = useState<{
    pageId: string;
    currentText: string;
    revision: number;
    online: boolean;
  } | null>(null);
  const entry = freshNotebook ?? (!online ? cachedNotebook : undefined);

  useEffect(() => {
    if (!navigator.onLine && !user) loadedOfflineShell.current = true;
    if (online && loadedOfflineShell.current && navigator.onLine) {
      window.location.reload();
      return;
    }
    if (online && freshNotebook) void prepareOfflineNotebook().catch(() => {});
  }, [online, freshNotebook, user]);

  if (outline && (!compact || outline.pageId !== currentPage?.id))
    setOutline(null);

  const handleCreatePage = async () => {
    setCreateError(false);
    try {
      await createPage();
    } catch {
      setCreateError(true);
    }
  };

  const [widePages, setWidePages] = useLocalStorage<Record<string, boolean>>(
    "notebook:wide-pages",
    {},
  );
  const highlight = useMemo(
    () =>
      match && match.pageId === currentPage?.id
        ? {
            ...match,
            related: results.filter(
              (other) =>
                other.pageId === match.pageId && other.anchor !== match.anchor,
            ),
          }
        : undefined,
    [results, match, currentPage?.id],
  );
  if ((notebookQuery.isPending && online) || isPending) {
    return (
      <div
        className="flex min-h-svh items-center justify-center gap-2"
        role="status"
        aria-label={t("loading")}
      >
        <Spinner
          role="presentation"
          aria-hidden="true"
          aria-label={undefined}
        />
        <span>{t("loading")}</span>
      </div>
    );
  }

  if (isError || !entry) {
    return (
      <Empty className="min-h-svh">
        <EmptyHeader>
          <EmptyTitle>{t("errors.unavailable.title")}</EmptyTitle>
          <EmptyDescription>
            {t("errors.unavailable.description")}
          </EmptyDescription>
        </EmptyHeader>
        <Button
          type="button"
          variant="outline"
          onClick={() => {
            void notebookQuery.refetch();
            void refetch();
          }}
        >
          {t("errors.unavailable.retry")}
        </Button>
      </Empty>
    );
  }

  const { notebook, accessRole } = entry;
  const activeIds = new Set(pages.map((page) => page.id));
  const hits = results.filter((item) => activeIds.has(item.pageId));
  const index = hits.findIndex(
    (item) => item.pageId === match?.pageId && item.anchor === match?.anchor,
  );
  const canEdit = Boolean(actorId) && editableRoles.includes(accessRole);
  const pageHistory = history?.pageId === currentPage?.id ? history : null;
  const recovery = online &&
    canEdit &&
    actorId &&
    Boolean(missingPages?.length) && (
      <RecoverMissingPages
        pages={missingPages}
        actorId={actorId}
        onRecovered={async (page) => {
          await refetch();
          selectPage(page);
        }}
      />
    );

  if (!currentPage) {
    return (
      <Empty className="min-h-svh">
        {recovery}
        <EmptyHeader>
          <EmptyTitle>{notebook.name}</EmptyTitle>
          <EmptyDescription>
            {t("notebook.page.emptyNotebook")}
          </EmptyDescription>
        </EmptyHeader>
        {createError && (
          <p role="alert" className="text-sm text-destructive">
            {t("errors.unknown_error")}
          </p>
        )}
        {canEdit && (
          <Button
            type="button"
            disabled={isCreatingPage}
            onClick={() => void handleCreatePage()}
          >
            {isCreatingPage && <Spinner />}
            {t("notebook.page.createFirst")}
          </Button>
        )}
        {canEdit && actorId && online && (
          <DeletedPages actorId={actorId} notebookId={notebookId} />
        )}
      </Empty>
    );
  }

  return (
    <div className="relative flex min-h-svh flex-col bg-background text-foreground">
      {online && user && freshNotebook && (
        <RecordOpen kind="notebook" resourceId={notebookId} actorId={user.id} />
      )}
      {user && online && (
        <PersonalNavigation
          actor={user.id}
          compact
          pages={pageTree(pages).map((row) => row.page)}
          onPage={(id) => {
            const page = pages.find((p) => p.id === id);
            if (page) {
              setMatch(undefined);
              setHistory(null);
              selectPage(page);
            }
          }}
          onPdf={() => setShareTab("export")}
        />
      )}
      <header className="border-b bg-background">
        <div className="flex min-h-14 items-center justify-between gap-2 px-3 sm:gap-4 sm:px-5">
          <PageSwitcher
            onResults={setResults}
            online={online}
            pages={pages}
            currentPage={currentPage}
            accessRole={canEdit ? accessRole : "VIEWER"}
            actorId={actorId}
            onSettings={
              canEdit ? () => setSettingsId(currentPage.id) : undefined
            }
            onPageChange={(page) => {
              setMatch(undefined);
              setHistory(null);
              selectPage(page);
            }}
            onMatch={
              online
                ? (page, hit) => {
                    setHistory(null);
                    setMatch({ ...hit });
                    selectPage(page);
                  }
                : undefined
            }
            onCreatePage={() => void handleCreatePage()}
            onOpenOutline={
              compact
                ? (trigger) => setOutline({ pageId: currentPage.id, trigger })
                : undefined
            }
            isCreatingPage={isCreatingPage}
          />
          <div className="flex shrink-0 items-center gap-1 sm:gap-2">
            <div ref={setEditorActions} className="flex items-center gap-1" />
            <Button
              type="button"
              size="sm"
              className="shrink-0 max-sm:size-9 max-sm:bg-transparent max-sm:p-0 max-sm:text-foreground max-sm:hover:bg-muted"
              aria-label={t("board.share.tabs.share")}
              onClick={() => setShareTab("share")}
            >
              <Share aria-hidden />
              <span className="hidden sm:inline">
                {t("board.share.tabs.share")}
              </span>
            </Button>
          </div>
        </div>
        {createError && (
          <p role="alert" className="px-4 pb-2 text-xs text-destructive">
            {t("errors.unknown_error")}
          </p>
        )}
      </header>
      {online && index >= 0 && match?.pageId === currentPage.id && (
        <div className="fixed bottom-4 right-4 z-20 flex items-center gap-1 rounded-md border bg-popover pl-3 text-sm shadow-sm">
          <span role="status">
            {t("notebook.editor.matchCount", {
              index: index + 1,
              total: hits.length,
            })}
          </span>
          {([-1, 1] as const).map((delta) => (
            <Button
              key={delta}
              variant="ghost"
              size="icon-sm"
              aria-label={t(
                delta === 1
                  ? "notebook.editor.nextMatch"
                  : "notebook.editor.previousMatch",
              )}
              onClick={() => {
                const next = hits[(index + delta + hits.length) % hits.length];
                setMatch({ ...next });
                selectPage(pages.find((page) => page.id === next.pageId)!);
              }}
            >
              {delta === 1 ? <ArrowDown /> : <ArrowUp />}
            </Button>
          ))}
          <Button
            size="icon-sm"
            variant="ghost"
            aria-label={t("notebook.editor.closeSearch")}
            onClick={() => {
              setResults([]);
              setMatch(undefined);
            }}
          >
            <X />
          </Button>
        </div>
      )}
      {shareTab && (
        <NotebookActionDialog
          initialTab={shareTab}
          action="share"
          value={entry}
          online={online}
          close={() => setShareTab(undefined)}
          exportContent={
            <ExportNotebookPdf
              pages={pageTree(pages).map((row) => row.page)}
              notebookId={notebookId}
              pageId={currentPage.id}
              online={online}
            />
          }
        />
      )}
      {recovery}
      {syncError && (
        <p role="status" className="px-4 text-sm">
          {t("notebookSyncPending")}
        </p>
      )}
      {canEdit && settingsId === currentPage.id && (
        <PageSettings
          wide={widePages?.[currentPage.id] === true}
          onWidthChange={(wide) =>
            setWidePages((before) => ({ ...before, [currentPage.id]: wide }))
          }
          page={currentPage}
          pages={pages}
          actorId={actorId}
          onClose={() => setSettingsId(null)}
        />
      )}
      <HistoryPanel
        open={pageHistory !== null}
        onOpenChange={(open) => {
          if (!open) setHistory(null);
        }}
        pageId={currentPage.id}
        revision={pageHistory?.revision ?? currentPage.revision}
        currentText={pageHistory?.currentText ?? ""}
        canEdit={canEdit}
        online={online && (pageHistory?.online ?? true)}
      >
        <NotebookEditor
          wide={widePages?.[currentPage.id] === true}
          match={highlight}
          notebookId={notebookId}
          notebookName={notebook.name}
          page={currentPage}
          accessRole={accessRole}
          actorId={actorId}
          canConnect={isCurrentPageAcknowledged}
          mobileOutline={
            compact && outline?.pageId === currentPage.id
              ? { trigger: outline.trigger, close: () => setOutline(null) }
              : undefined
          }
          actionsContainer={editorActions}
          onOpenHistory={(details) =>
            setHistory({ pageId: currentPage.id, ...details })
          }
        />
      </HistoryPanel>
    </div>
  );
}
