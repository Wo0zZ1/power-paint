import { useQuery } from "@tanstack/react-query";
import {
  BookOpen,
  History,
  Star,
  LayoutDashboard,
  Pin,
  PinOff,
  StarOff,
} from "lucide-react";
import Link from "next/link";
import { useFormatter, useTranslations } from "next-intl";
import { useState } from "react";

import { ROUTES } from "@/shared/config";
import { Button, ContentState, RetryState, LoadingState } from "@/shared/ui";

import {
  libraryRows,
  loadLibraryPage,
} from "@/entities/resource/model/library";

import { useFavorites } from "@/features/personal-library/useFavorites";

export function PersonalList({
  actor,
  list,
}: {
  actor: string;
  list: "favorites" | "history";
}) {
  const { rows, change } = useFavorites(actor);
  const errors = useTranslations("errors");
  const t = useTranslations("library"),
    format = useFormatter();
  const history = useQuery({
    queryKey: ["library", actor, "history"],
    queryFn: ({ signal }) => libraryRows("history", signal),
    enabled: list === "history",
  });
  const source = list === "history" ? history : rows;
  const [count, setCount] = useState(10);
  const entries = source.data?.slice(0, count);
  const result = useQuery({
    queryKey: ["library", actor, list, "names", entries],
    enabled: Boolean(entries),
    gcTime: 0,
    queryFn: ({ signal }) => loadLibraryPage(entries ?? [], fetch, signal),
  });
  if (source.isError || result.isError)
    return (
      <RetryState
        layout="panel"
        title={errors("unknown_error")}
        label={t("retry")}
        busy={(source.isError ? source : result).isFetching}
        onRetry={() => void (source.isError ? source : result).refetch()}
      />
    );
  if (result.isPending) return <LoadingState label={t("loading")} />;
  const more = count < (source.data?.length ?? 0);
  return (
    <div className="max-h-[65dvh] overflow-y-auto">
      {!result.data.length && !more && (
        <ContentState
          layout="panel"
          icon={list === "history" ? <History /> : <Star />}
          title={t(list === "history" ? "noHistory" : "noFavorites")}
        />
      )}
      {result.data.map((row) => {
        const Icon = row.kind === "board" ? LayoutDashboard : BookOpen;
        const PinIcon = row.pinned ? PinOff : Pin;
        const action = row.pinned ? "unpin" : "pin";
        return (
          <div
            className="flex items-center gap-1 border-b py-2 last:border-b-0"
            key={row.kind + row.resourceId}
          >
            <Link
              className="flex min-w-0 flex-1 items-center gap-3 rounded-md p-2 text-sm hover:bg-muted"
              href={
                row.kind === "board"
                  ? ROUTES.BOARD(row.resourceId)
                  : ROUTES.NOTEBOOK(row.resourceId)
              }
            >
              <Icon className="size-4 shrink-0 text-muted-foreground" />
              <span className="truncate">{row.name}</span>
              {list === "history" && row.openedAt && (
                <time className="ml-auto shrink-0 text-xs text-muted-foreground">
                  {format.dateTime(new Date(row.openedAt), {
                    dateStyle: "short",
                    timeStyle: "short",
                  })}
                </time>
              )}
            </Link>
            {list === "favorites" && (
              <>
                <Button
                  size="icon-sm"
                  variant={row.pinned ? "secondary" : "ghost"}
                  disabled={change.isPending}
                  aria-label={t(action) + " " + row.name}
                  onClick={() => change.mutate({ target: row, action })}
                >
                  <PinIcon />
                </Button>
                <Button
                  size="icon-sm"
                  variant="ghost"
                  disabled={change.isPending}
                  aria-label={t("remove") + " " + row.name}
                  onClick={() =>
                    change.mutate({ target: row, action: "remove" })
                  }
                >
                  <StarOff />
                </Button>
              </>
            )}
          </div>
        );
      })}
      {more && (
        <Button variant="ghost" onClick={() => setCount((value) => value + 10)}>
          {t("more")}
        </Button>
      )}
    </div>
  );
}
