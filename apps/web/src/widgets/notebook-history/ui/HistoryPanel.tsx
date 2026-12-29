"use client";

import { X } from "lucide-react";
import { useTranslations } from "next-intl";
import { type ReactNode, useRef, useState } from "react";

import { useWindowSize } from "@/shared/lib/hooks";
import { cn } from "@/shared/lib/utils";
import {
  Button,
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  Input,
  Label,
  ScrollArea,
  RetryState,
  LoadingState,
} from "@/shared/ui";

import { useCreateNotebookVersionMutation } from "@/entities/notebook-page/model/mutations";
import {
  usePageVersionPreviewQuery,
  usePageVersionsQuery,
} from "@/entities/notebook-page/model/queries";

import { useRestoreNotebookVersion } from "@/features/restore-notebook-version";

import { diffVersionText } from "../model/diffText";

import { NotebookSnapshotPreview } from "./NotebookSnapshotPreview";
import { VersionDiff } from "./VersionDiff";

interface HistoryPanelProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  pageId: string;
  revision: number;
  currentText: string;
  canEdit: boolean;
  online: boolean;
  children?: ReactNode;
}

export function HistoryPanel({
  open,
  onOpenChange,
  pageId,
  revision,
  currentText,
  canEdit,
  online,
  children,
}: HistoryPanelProps) {
  const t = useTranslations();
  const { width } = useWindowSize();
  const compact = width < 1024;
  const [selection, setSelection] = useState<{
    pageId: string;
    versionId: string;
  } | null>(null);
  const selectedButton = useRef<HTMLButtonElement>(null);
  const [name, setName] = useState("");
  const [actionError, setActionError] = useState(false);
  const selectedId =
    open && selection?.pageId === pageId ? selection.versionId : null;
  const versions = usePageVersionsQuery(pageId, open);
  const preview = usePageVersionPreviewQuery(pageId, selectedId);
  const snapshot = selectedId ? preview.data : undefined;
  const desktopPreview = !compact && Boolean(snapshot);
  const createVersion = useCreateNotebookVersionMutation();
  const restoration = useRestoreNotebookVersion({
    pageId,
    versionId: selectedId ?? "",
    revision,
    online,
  });

  const handleOpenChange = (nextOpen: boolean) => {
    if (!nextOpen) setSelection(null);
    onOpenChange(nextOpen);
  };

  const list = (
    <>
      {canEdit && online && (
        <form
          className="grid gap-2 border-b p-3"
          onSubmit={async (event) => {
            event.preventDefault();
            setActionError(false);
            try {
              await createVersion.mutateAsync({ pageId, data: { name } });
              setName("");
            } catch {
              setActionError(true);
            }
          }}
        >
          <Label htmlFor="version-name">{t("versionName")}</Label>
          <Input
            id="version-name"
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
          <Button
            type="submit"
            size="sm"
            disabled={!name.trim() || createVersion.isPending}
          >
            {t("createVersion")}
          </Button>
        </form>
      )}
      <ScrollArea className="min-h-0 flex-1">
        <div
          role="radiogroup"
          aria-label={t("history")}
          className="flex flex-col gap-1 p-3"
        >
          {versions.isPending && <LoadingState label={t("loading")} />}
          {versions.isError && (
            <RetryState
              layout="panel"
              title={t("errors.unknown_error")}
              label={t("errors.unavailable.retry")}
              busy={versions.isFetching}
              onRetry={() => void versions.refetch()}
            />
          )}
          {versions.data?.map((version) => (
            <Button
              key={version.id}
              type="button"
              role="radio"
              aria-checked={selectedId === version.id}
              ref={selectedId === version.id ? selectedButton : undefined}
              variant={selectedId === version.id ? "secondary" : "ghost"}
              className="h-auto justify-start whitespace-normal text-left"
              onClick={() => setSelection({ pageId, versionId: version.id })}
            >
              <span>
                {version.name ||
                  t(
                    version.type === "named"
                      ? "namedVersion"
                      : "automaticVersion",
                  )}
                <small className="block text-muted-foreground">
                  {new Date(version.createdAt).toLocaleString()}
                </small>
              </span>
            </Button>
          ))}
        </div>
      </ScrollArea>
      {actionError && <p role="alert">{t("errors.unknown_error")}</p>}
    </>
  );

  const snapshotContent = snapshot && (
    <>
      <header
        className={cn(
          "mb-3 flex flex-wrap items-center gap-2",
          desktopPreview &&
            "rounded-lg bg-foreground px-3 py-2 text-background",
        )}
      >
        <h2 className="text-sm font-semibold">{t("versionPreview")}</h2>
        {desktopPreview && (
          <time className="text-xs">
            {new Date(snapshot.version.createdAt).toLocaleString()}
          </time>
        )}
        {canEdit && (
          <Button
            type="button"
            size="sm"
            variant={desktopPreview ? "secondary" : "default"}
            className={cn(desktopPreview && "ml-auto")}
            disabled={!online || restoration.isPending}
            onClick={() => void restoration.restore()}
          >
            {t("restoreVersion")}
          </Button>
        )}
        {desktopPreview && (
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            className={cn(
              "hover:bg-background/10 hover:text-background dark:hover:bg-background/10",
              !canEdit && "ml-auto",
            )}
            aria-label={t("closeVersionPreview")}
            onClick={() => {
              setSelection(null);
              selectedButton.current?.focus();
            }}
          >
            <X aria-hidden="true" />
          </Button>
        )}
      </header>
      {snapshot.content && (
        <NotebookSnapshotPreview
          state={snapshot.content}
          label={t("versionPreview")}
        />
      )}
      <VersionDiff
        lines={diffVersionText(currentText, snapshot.diffText ?? snapshot.text)}
      />
      {!online && (
        <p className="mt-2 text-sm text-muted-foreground">
          {t("offlineHistory")}
        </p>
      )}
      {restoration.error && (
        <p role="alert" className="mt-2 text-sm text-destructive">
          {t(
            restoration.error === "conflict"
              ? "revisionConflict"
              : restoration.error === "offline"
                ? "offlineHistory"
                : "errors.unknown_error",
          )}
        </p>
      )}
    </>
  );

  return (
    <div
      className={cn(
        "relative flex-1",
        desktopPreview
          ? "grid grid-cols-[minmax(0,1fr)_22rem] items-start gap-4 pr-4"
          : "flex flex-col",
      )}
    >
      <div
        className={cn(
          "min-w-0 flex-1 flex-col",
          desktopPreview ? "hidden" : "flex",
        )}
      >
        {children}
      </div>
      {desktopPreview && (
        <section
          aria-label={t("versionPreview")}
          className="mx-auto w-full min-w-0 max-w-[48rem] overflow-x-auto px-10 pt-3 pb-16 wrap-anywhere"
        >
          {snapshotContent}
        </section>
      )}
      {compact ? (
        <Dialog open={open} onOpenChange={handleOpenChange}>
          <DialogContent
            SRCloseText={t("closeHistory")}
            className="inset-0 top-0 left-0 flex h-dvh max-w-none translate-x-0 translate-y-0 flex-col gap-0 rounded-none p-0 sm:max-w-none"
          >
            <DialogHeader className="border-b p-4">
              <DialogTitle>{t("history")}</DialogTitle>
            </DialogHeader>
            {list}
            {snapshot && (
              <div className="max-h-1/2 overflow-auto border-t p-3">
                {snapshotContent}
              </div>
            )}
          </DialogContent>
        </Dialog>
      ) : (
        open && (
          <aside
            role="region"
            aria-label={t("history")}
            className={cn(
              "z-40 flex max-h-[calc(100svh-10rem)] w-88 flex-col rounded-xl border bg-popover shadow-lg",
              desktopPreview
                ? "sticky top-3 mt-3 h-[calc(100svh-10rem)]"
                : "absolute top-3 right-4 bottom-4",
            )}
          >
            <div className="flex items-center justify-between border-b px-4 py-3">
              <strong>{t("history")}</strong>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                aria-label={t("closeHistory")}
                onClick={() => handleOpenChange(false)}
              >
                <X aria-hidden="true" />
              </Button>
            </div>
            {list}
          </aside>
        )
      )}
    </div>
  );
}
