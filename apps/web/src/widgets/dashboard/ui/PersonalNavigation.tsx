"use client";
import { useQuery } from "@tanstack/react-query";
import {
  Mail,
  Trash2,
  History,
  Search,
  Settings,
  Star,
  User,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useState, useEffect } from "react";

import { ROUTES } from "@/shared/config";
import { useOnlineStatus } from "@/shared/lib/hooks/useOnlineStatus";
import { useTheme } from "@/shared/lib/theme";
import { Button, Dialog, DialogContent, DialogTitle } from "@/shared/ui";
import {
  Command,
  CommandInput,
  CommandList,
  CommandItem,
  CommandGroup,
} from "@/shared/ui/command";

import {
  fetchResourcePage,
  resourcePageParams,
} from "@/entities/resource/model/resourcePage";
import { resourceData } from "@/entities/resource/model/types";
import {
  useGetManageableWorkspacesQuery,
  type Workspace,
} from "@/entities/workspace";

import { CreateBoardModal } from "@/features/create-board";
import { CreateNotebookModal } from "@/features/create-notebook";
import { MaterialList } from "@/features/material-actions/MaterialList";

import { shortcut } from "../model/shortcut";

import { PersonalList } from "./PersonalList";

type Panel = "trash" | "invitations" | "favorites" | "history" | "commands";

interface Context {
  pages?: { id: string; title: string }[];
  onPage?: (id: string) => void;
  onPdf?: () => void;
}
export function PersonalNavigation({
  actor,
  compact,
  ...context
}: Context & { actor: string; compact?: boolean }) {
  const [creation, setCreation] = useState<{
    workspace: Workspace;
    kind: "board" | "book";
  }>();
  const t = useTranslations("library");
  const [panel, setPanel] = useState<Panel>();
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
                <Palette
                  {...context}
                  create={(workspace, kind) => {
                    setPanel(undefined);
                    setCreation({ workspace, kind });
                  }}
                  actor={actor}
                  open={setPanel}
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

function Palette({
  actor,
  open,
  pages,
  onPage,
  onPdf,
  create,
}: Context & {
  create: (workspace: Workspace, kind: "board" | "book") => void;
  actor: string;
  open: (panel?: Panel) => void;
}) {
  const label = useTranslations();
  const { setThemePreference } = useTheme();
  const online = useOnlineStatus();
  const { data } = useGetManageableWorkspacesQuery();
  const workspace = data?.items.find(
    (i) => i.workspace.type === "personal",
  )?.workspace;
  const t = useTranslations("library"),
    router = useRouter();
  const [input, setInput] = useState(""),
    [query, setQuery] = useState("");
  useEffect(() => {
    const timer = setTimeout(() => setQuery(input.trim()), 500);
    return () => clearTimeout(timer);
  }, [input]);
  const results = useQuery({
    queryKey: ["palette", actor, query],
    enabled: Boolean(query),
    gcTime: 0,
    queryFn: ({ signal }) =>
      fetchResourcePage({
        params: resourcePageParams({ q: query }, 6),
        signal,
      }),
  });
  function go(path: string) {
    open();
    router.push(path);
  }
  return (
    <Command shouldFilter={false}>
      <CommandInput
        value={input}
        onValueChange={setInput}
        placeholder={t("placeholder")}
        aria-label={t("commands")}
      />
      <CommandList>
        <CommandGroup>
          {pages
            ?.filter((page) =>
              (page.title || label("notebook.page.untitled"))
                .toLocaleLowerCase()
                .includes(input.trim().toLocaleLowerCase()),
            )
            .map((page) => (
              <CommandItem
                key={page.id}
                value={"page" + page.id}
                onSelect={() => {
                  open();
                  onPage?.(page.id);
                }}
              >
                {page.title || label("notebook.page.untitled")}
              </CommandItem>
            ))}
          {(
            [
              [
                "themeAction",
                () => {
                  open();
                  setThemePreference(
                    document.documentElement.classList.contains("dark")
                      ? "light"
                      : "dark",
                  );
                },
              ],
              [
                "newBoardAction",
                online && workspace ? () => create(workspace, "board") : null,
              ],
              [
                "newBookAction",
                online && workspace ? () => create(workspace, "book") : null,
              ],
              [
                "pdfAction",
                online && onPdf
                  ? () => {
                      open();
                      onPdf();
                    }
                  : null,
              ],
            ] as const
          ).map(([key, run]) =>
            run &&
            label("notebook.editor." + key)
              .toLocaleLowerCase()
              .includes(input.trim().toLocaleLowerCase()) ? (
              <CommandItem key={key} value={key} onSelect={run}>
                {label("notebook.editor." + key)}
              </CommandItem>
            ) : null,
          )}
        </CommandGroup>
        {query && (
          <CommandGroup heading={t("results")}>
            {results.isError ? (
              <CommandItem onSelect={() => void results.refetch()}>
                {t("retry")}
              </CommandItem>
            ) : results.isPending ? (
              t("loading")
            ) : !results.data.items.length ? (
              t("empty")
            ) : (
              results.data.items.map((item) => {
                const { id, name } = resourceData(item);
                return (
                  <CommandItem
                    key={item.kind + id}
                    value={item.kind + id}
                    onSelect={() =>
                      go(
                        item.kind === "board"
                          ? ROUTES.BOARD(id)
                          : ROUTES.NOTEBOOK(id),
                      )
                    }
                  >
                    {name}
                  </CommandItem>
                );
              })
            )}
          </CommandGroup>
        )}
        <CommandGroup>
          {(
            [
              ["favorites", Star],
              ["history", History],
              ["trash", Trash2],
              ["invitations", Mail],
              ["profile", User],
              ["settings", Settings],
            ] as const
          )
            .filter(([name]) =>
              t(name).toLowerCase().includes(query.toLowerCase()),
            )
            .map(([name, Icon]) => (
              <CommandItem
                key={name}
                onSelect={() =>
                  name === "profile"
                    ? go(ROUTES.PROFILE(actor))
                    : name === "settings"
                      ? go(ROUTES.SETTINGS)
                      : open(name)
                }
              >
                <Icon />
                {t(name)}
              </CommandItem>
            ))}
        </CommandGroup>
      </CommandList>
    </Command>
  );
}
