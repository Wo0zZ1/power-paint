"use client";

import type { AccessRole, NotebookPage } from "@power-paint/contracts";
import {
  Check,
  ChevronDown,
  FileText,
  GripVertical,
  ListTree,
  Plus,
  Search,
  Settings2,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { useRef, useState, type DragEvent } from "react";

import {
  Button,
  Input,
  Popover,
  PopoverContent,
  PopoverTrigger,
  Separator,
} from "@/shared/ui";

import type { PageMatch } from "@/entities/notebook-page";

import {
  dropPlacement,
  planPageDrop,
  type PageDropPlacement,
} from "../model/pageDrop";
import { pageTree } from "../model/pageTree";
import { usePageDrop } from "../model/usePageDrop";
import { useTouchDrop } from "../model/useTouchDrop";

import { ContentMatches } from "./ContentMatches";
import { DeletedPages } from "./DeletedPages";

interface PageSwitcherProps {
  online?: boolean;
  onResults?: (items: PageMatch[]) => void;
  onMatch?: (page: NotebookPage, hit: PageMatch) => void;
  pages: NotebookPage[];
  currentPage: NotebookPage;
  accessRole: AccessRole;
  actorId?: string | null;
  onPageChange: (page: NotebookPage) => void;
  onCreatePage: () => void;
  onOpenOutline?: (trigger: HTMLButtonElement) => void;
  onSettings?: () => void;
  isCreatingPage?: boolean;
}

const editableRoles: AccessRole[] = ["OWNER", "ADMIN", "EDITOR"];

export function PageSwitcher({
  online,
  onMatch,
  onResults,
  pages,
  currentPage,
  accessRole,
  actorId = null,
  onPageChange,
  onCreatePage,
  onOpenOutline,
  onSettings,
  isCreatingPage = false,
}: PageSwitcherProps) {
  const t = useTranslations();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [indicator, setIndicator] = useState<{
    targetId: string;
    placement: PageDropPlacement;
  } | null>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const openOutlineAfterClose = useRef(false);
  const canEdit = editableRoles.includes(accessRole);
  const normalizedQuery = query.trim().toLocaleLowerCase();
  const { dropPage, busy, error } = usePageDrop({ pages, actorId });
  const canDrag = canEdit && Boolean(actorId) && !normalizedQuery && !busy;
  const touch = useTouchDrop(open && canDrag, pages, setIndicator, dropPage);
  const showHandles = canEdit && !normalizedQuery;
  const visiblePages = pageTree(pages).filter(({ page }) =>
    (page.title || t("notebook.page.untitled"))
      .toLocaleLowerCase()
      .includes(normalizedQuery),
  );
  const currentTitle = currentPage.title || t("notebook.page.untitled");

  const selectPage = (page: NotebookPage) => {
    onPageChange(page);
    setOpen(false);
    setQuery("");
  };

  const resetDrag = () => {
    setDraggedId(null);
    setIndicator(null);
  };

  const targetAtPointer = (event: DragEvent<HTMLElement>, pageId: string) => {
    const rect = event.currentTarget.getBoundingClientRect();
    return {
      targetId: pageId,
      placement: dropPlacement(event.clientY - rect.top, rect.height),
    };
  };

  return (
    <div className="flex min-w-0 items-center gap-1">
      <Popover
        open={open}
        onOpenChange={(nextOpen) => {
          setOpen(nextOpen);
          if (!nextOpen) resetDrag();
        }}
      >
        <PopoverTrigger asChild>
          <Button
            ref={trigger}
            type="button"
            variant="outline"
            size="sm"
            className="h-9 min-w-0 max-w-64 shrink justify-start px-2.5 sm:px-3"
          >
            <FileText aria-hidden="true" className="text-muted-foreground" />
            <span className="truncate">{currentTitle}</span>
            <ChevronDown aria-hidden="true" className="text-muted-foreground" />
          </Button>
        </PopoverTrigger>
        <PopoverContent
          align="start"
          className="w-72 max-w-[calc(100vw-1.5rem)] p-2"
          onCloseAutoFocus={(event) => {
            if (!openOutlineAfterClose.current) return;
            openOutlineAfterClose.current = false;
            if (!trigger.current || !onOpenOutline) return;
            event.preventDefault();
            onOpenOutline(trigger.current);
          }}
        >
          <div className="relative">
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
            />
            <Input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder={t("notebook.page.searchPlaceholder")}
              aria-label={t("notebook.page.searchLabel")}
              className="pl-9"
            />
          </div>

          <div
            role="group"
            onKeyDown={(event) => {
              if (!["ArrowUp", "ArrowDown"].includes(event.key)) return;
              const rows = Array.from(
                event.currentTarget.querySelectorAll<HTMLButtonElement>(
                  "[data-page-id] button",
                ),
              );
              const i = rows.indexOf(event.target as HTMLButtonElement);
              if (i < 0) return;
              event.preventDefault();
              rows[i + (event.key === "ArrowUp" ? -1 : 1)]?.focus();
            }}
            className="mt-2 flex max-h-72 flex-col gap-0.5 overflow-y-auto"
            aria-label={t("notebook.page.list")}
          >
            {visiblePages.map(({ page, depth }) => {
              const title = page.title || t("notebook.page.untitled");
              const isCurrent = page.id === currentPage.id;
              const rowPlacement =
                indicator?.targetId === page.id ? indicator.placement : null;

              return (
                <div
                  key={page.id}
                  data-page-id={page.id}
                  data-drop-placement={rowPlacement ?? undefined}
                  draggable={canDrag}
                  onDragStart={
                    canDrag
                      ? (event) => {
                          event.dataTransfer.setData("text/plain", page.id);
                          event.dataTransfer.effectAllowed = "move";
                          setDraggedId(page.id);
                          setIndicator(null);
                        }
                      : undefined
                  }
                  onDragOver={
                    canDrag
                      ? (event) => {
                          if (!draggedId) return;
                          const target = targetAtPointer(event, page.id);
                          if (!planPageDrop(pages, draggedId, target)) {
                            setIndicator((prev) => (prev ? null : prev));
                            return;
                          }
                          event.preventDefault();
                          event.dataTransfer.dropEffect = "move";
                          setIndicator((prev) =>
                            prev?.targetId === target.targetId &&
                            prev.placement === target.placement
                              ? prev
                              : target,
                          );
                        }
                      : undefined
                  }
                  onDrop={
                    canDrag
                      ? (event) => {
                          event.preventDefault();
                          const sourceId =
                            draggedId ||
                            event.dataTransfer.getData("text/plain");
                          const target = targetAtPointer(event, page.id);
                          resetDrag();
                          if (!sourceId || busy) return;
                          void dropPage(sourceId, target);
                        }
                      : undefined
                  }
                  onDragEnd={canDrag ? resetDrag : undefined}
                  className="relative rounded-md"
                >
                  {rowPlacement === "inside" && (
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0 z-10 rounded-md ring-2 ring-primary ring-inset"
                    />
                  )}
                  {rowPlacement === "before" && (
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-x-2 top-0 z-10 h-0.5 bg-primary"
                    />
                  )}
                  {rowPlacement === "after" && (
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-x-2 bottom-0 z-10 h-0.5 bg-primary"
                    />
                  )}
                  <Button
                    type="button"
                    size="sm"
                    className="w-full justify-start"
                    style={{ paddingInlineStart: 12 + Math.min(depth, 8) * 16 }}
                    variant={isCurrent ? "secondary" : "ghost"}
                    onPointerDown={touch.resetClick}
                    onClick={(e) => {
                      if (!e.detail || touch.allowClick()) selectPage(page);
                    }}
                  >
                    {showHandles && (
                      <span
                        {...touch.handle(page.id)}
                        className="flex h-8 w-6 touch-none items-center justify-center select-none"
                        onContextMenu={(e) => e.preventDefault()}
                      >
                        <GripVertical
                          aria-hidden="true"
                          className="size-3.5 shrink-0 text-muted-foreground"
                        />
                      </span>
                    )}
                    <span className="truncate">{title}</span>
                    {isCurrent && (
                      <Check aria-hidden="true" className="ml-auto" />
                    )}
                  </Button>
                </div>
              );
            })}
            {onMatch && open ? (
              <ContentMatches
                onResults={onResults}
                key={currentPage.notebookId}
                notebookId={currentPage.notebookId}
                query={query}
                hasTitles={visiblePages.length > 0}
                onSelect={(hit) => {
                  const target = pages.find((page) => page.id === hit.pageId);
                  if (!target) return;
                  onMatch(target, hit);
                  setOpen(false);
                  setQuery("");
                }}
              />
            ) : (
              visiblePages.length === 0 && (
                <p className="px-3 py-6 text-center text-sm text-muted-foreground">
                  {t("notebook.page.empty")}
                </p>
              )
            )}
          </div>

          {error && (
            <p role="alert" className="px-2 pt-2 text-xs text-destructive">
              {t("errors.unknown_error")}
            </p>
          )}

          {online && actorId && (
            <Button
              className="w-full justify-start"
              variant="ghost"
              size="sm"
              onClick={() => {
                setOpen(false);
                window.dispatchEvent(new Event("paint-commands"));
              }}
            >
              {t("library.commands")}
            </Button>
          )}
          {onOpenOutline && (
            <>
              <Separator />
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="justify-start"
                onClick={() => {
                  openOutlineAfterClose.current = true;
                  setOpen(false);
                  setQuery("");
                }}
              >
                <ListTree
                  aria-hidden="true"
                  className="text-muted-foreground"
                />
                {t("notebook.editor.outline")}
              </Button>
            </>
          )}

          {canEdit && (
            <>
              <Separator />
              {online && actorId && (
                <DeletedPages
                  actorId={actorId}
                  notebookId={currentPage.notebookId}
                />
              )}
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="w-full"
                disabled={isCreatingPage}
                onClick={onCreatePage}
              >
                <Plus aria-hidden="true" />
                {isCreatingPage ? t("creating") : t("notebook.page.create")}
              </Button>
            </>
          )}
        </PopoverContent>
      </Popover>

      {canEdit && onSettings && (
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          className="size-9 shrink-0 text-muted-foreground"
          aria-label={t("notebook.page.settings")}
          onClick={onSettings}
        >
          <Settings2 aria-hidden="true" />
        </Button>
      )}
    </div>
  );
}
