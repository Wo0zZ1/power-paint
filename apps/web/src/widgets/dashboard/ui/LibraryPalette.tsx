"use client";

import { useQuery } from "@tanstack/react-query";
import { History, Mail, Settings, Star, Trash2, User } from "lucide-react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useState } from "react";

import { ROUTES } from "@/shared/config";
import { useDebounce } from "@/shared/lib/hooks/useDebounce";
import { useOnlineStatus } from "@/shared/lib/hooks/useOnlineStatus";
import { useTheme } from "@/shared/lib/theme";
import {
  Command,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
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

export type LibraryPanel =
  "trash" | "invitations" | "favorites" | "history" | "commands";

export interface LibraryContext {
  pages?: { id: string; title: string }[];
  onPage?: (id: string) => void;
  onPdf?: () => void;
}

interface LibraryPaletteProps extends LibraryContext {
  actor: string;
  onCreate: (workspace: Workspace, kind: "board" | "book") => void;
  onOpenPanel: (panel?: LibraryPanel) => void;
}

export function LibraryPalette({
  actor,
  pages,
  onPage,
  onPdf,
  onCreate,
  onOpenPanel,
}: LibraryPaletteProps) {
  const label = useTranslations();
  const t = useTranslations("library");
  const router = useRouter();
  const { setThemePreference } = useTheme();
  const online = useOnlineStatus();
  const { data } = useGetManageableWorkspacesQuery();
  const workspace = data?.items.find(
    (item) => item.workspace.type === "personal",
  )?.workspace;
  const [input, setInput] = useState("");
  const query = useDebounce(input.trim(), 500);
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
    onOpenPanel();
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
                  onOpenPanel();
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
                  onOpenPanel();
                  setThemePreference(
                    document.documentElement.classList.contains("dark")
                      ? "light"
                      : "dark",
                  );
                },
              ],
              [
                "newBoardAction",
                online && workspace ? () => onCreate(workspace, "board") : null,
              ],
              [
                "newBookAction",
                online && workspace ? () => onCreate(workspace, "book") : null,
              ],
              [
                "pdfAction",
                online && onPdf
                  ? () => {
                      onOpenPanel();
                      onPdf();
                    }
                  : null,
              ],
            ] as const
          ).map(([key, run]) => {
            if (
              !run ||
              !label("notebook.editor." + key)
                .toLocaleLowerCase()
                .includes(input.trim().toLocaleLowerCase())
            )
              return null;
            return (
              <CommandItem key={key} value={key} onSelect={run}>
                {label("notebook.editor." + key)}
              </CommandItem>
            );
          })}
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
                      : onOpenPanel(name)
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
