"use client";
import { TRASH_RETENTION_MS } from "@power-paint/contracts";
import { useQuery } from "@tanstack/react-query";
import { Mail, Trash2 } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";

import { Button, ContentState, RetryState, LoadingState } from "@/shared/ui";

import { list } from "./api";
import { useMaterialAction } from "./useMaterialAction";

export function MaterialList({
  panel,
  actor,
}: {
  panel: "invitations" | "trash";
  actor: string;
}) {
  const errors = useTranslations("errors");
  const format = useFormatter();
  const t = useTranslations("materials"),
    labels = useTranslations("resources");
  const rows = useQuery({
    queryKey: ["materials", actor, panel],
    gcTime: 0,
    queryFn: ({ signal }) => list(panel, signal),
  });
  const change = useMaterialAction();
  if (rows.isPending) return <LoadingState label={t("loading")} />;
  if (rows.isError)
    return (
      <RetryState
        layout="panel"
        title={errors("unknown_error")}
        label={t("retry")}
        busy={rows.isFetching}
        onRetry={() => void rows.refetch()}
      />
    );
  if (!rows.data.length)
    return (
      <ContentState
        layout="panel"
        icon={panel === "trash" ? <Trash2 /> : <Mail />}
        title={t(panel === "trash" ? "noTrash" : "noInvitations")}
      />
    );
  const groups =
    panel === "trash"
      ? (["trash"] as const)
      : (["incoming", "outgoing"] as const);
  return (
    <div className="max-h-[65dvh] space-y-4 overflow-auto">
      {groups.map((group) => {
        const entries = rows.data.filter(
          (row) => group === "trash" || row.incoming === (group === "incoming"),
        );
        if (!entries.length) return null;
        return (
          <section key={group}>
            {group !== "trash" && (
              <h3 className="text-sm font-medium text-muted-foreground">
                {t(group)}
              </h3>
            )}
            {entries.map(({ id, kind, name, contact, incoming, trash }) => (
              <div
                key={kind + id}
                className="flex flex-wrap items-center justify-between gap-2 border-b py-3 last:border-0"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">{name}</p>
                  <p className="truncate text-xs text-muted-foreground">
                    {labels(kind)} {contact}
                  </p>
                  {trash && (
                    <p className="text-xs text-muted-foreground">
                      {t("expires", {
                        date: format.dateTime(
                          new Date(
                            Date.parse(trash.deletedAt) + TRASH_RETENTION_MS,
                          ),
                          { dateStyle: "medium", timeStyle: "short" },
                        ),
                      })}
                    </p>
                  )}
                </div>
                <div className="flex gap-2">
                  {group === "trash" || incoming ? (
                    <Button
                      size="sm"
                      disabled={change.isPending}
                      onClick={() =>
                        change.mutate({
                          kind,
                          id,
                          type: group === "trash" ? "restore" : "accept",
                        })
                      }
                    >
                      {t(group === "trash" ? "restore" : "accept")}
                    </Button>
                  ) : null}
                  {group !== "trash" && (
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={change.isPending}
                      onClick={() =>
                        change.mutate({ kind, id, type: "dismiss" })
                      }
                    >
                      {t(incoming ? "decline" : "cancel")}
                    </Button>
                  )}
                </div>
              </div>
            ))}
          </section>
        );
      })}
    </div>
  );
}
