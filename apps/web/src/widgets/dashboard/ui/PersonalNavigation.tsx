"use client";

import { History, Mail, Search, Star, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";

import { Button, Dialog, DialogContent, DialogTitle } from "@/shared/ui";

import type { Workspace } from "@/entities/workspace";

import { CreateBoardModal } from "@/features/create-board";
import { CreateNotebookModal } from "@/features/create-notebook";
import { MaterialList } from "@/features/material-actions/MaterialList";

import { shortcut } from "../model/shortcut";

import {
  LibraryPalette,
  type LibraryContext,
  type LibraryPanel,
} from "./LibraryPalette";
import { PersonalList } from "./PersonalList";

export function PersonalNavigation({
  actor,
  compact,
  initialPanel,
  ...context
}: LibraryContext & {
  actor: string;
  compact?: boolean;
  initialPanel?: "trash" | "invitations";
}) {
  const [creation, setCreation] = useState<{
    workspace: Workspace;
    kind: "board" | "book";
  }>();
  const t = useTranslations("library");
  const [panel, setPanel] = useState<LibraryPanel | undefined>(initialPanel);

  useEffect(() => {
    if (!initialPanel) return;
    const url = new URL(window.location.href);
    if (url.searchParams.get("panel") !== initialPanel) return;
    url.searchParams.delete("panel");
    window.history.replaceState(window.history.state, "", url);
  }, [initialPanel]);

  useEffect(() => {
    function handle(event: KeyboardEvent) {
      if (!shortcut(event) || document.querySelector('[role="dialog"]')) return;
      event.preventDefault();
      setPanel("commands");
    }
    function show() {
      setPanel("commands");
    }
    window.addEventListener("paint-commands", show);
    window.addEventListener("keydown", handle, true);
    return () => {
      window.removeEventListener("keydown", handle, true);
      window.removeEventListener("paint-commands", show);
    };
  }, []);

  return (
    <>
      {!compact && (
        <div className="flex flex-wrap gap-1 border-b pb-3">
          {(
            [
              ["favorites", Star],
              ["history", History],
              ["trash", Trash2],
              ["invitations", Mail],
              ["commands", Search],
            ] as const
          ).map(([name, Icon]) => (
            <Button
              key={name}
              size="sm"
              variant="ghost"
              onClick={() => setPanel(name)}
            >
              <Icon />
              {t(name)}
            </Button>
          ))}
        </div>
      )}
      {creation &&
        (creation.kind === "board" ? (
          <CreateBoardModal
            workspace={creation.workspace}
            open
            onOpenChange={() => setCreation(undefined)}
          />
        ) : (
          <CreateNotebookModal
            workspace={creation.workspace}
            open
            onOpenChange={() => setCreation(undefined)}
          />
        ))}
      <Dialog
        open={Boolean(panel)}
        onOpenChange={(open) => {
          if (!open) setPanel(undefined);
        }}
      >
        <DialogContent
          className="max-h-[90dvh] max-w-[calc(100%-2rem)] overflow-y-auto sm:max-w-lg"
          aria-describedby={undefined}
          SRCloseText={t("close")}
        >
          {panel && (
            <>
              <DialogTitle>{t(panel)}</DialogTitle>
              {panel === "commands" ? (
                <LibraryPalette
                  {...context}
                  onCreate={(workspace, kind) => {
                    setPanel(undefined);
                    setCreation({ workspace, kind });
                  }}
                  actor={actor}
                  onOpenPanel={setPanel}
                />
              ) : panel === "trash" || panel === "invitations" ? (
                <MaterialList actor={actor} panel={panel} />
              ) : (
                <PersonalList actor={actor} list={panel} />
              )}
            </>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
