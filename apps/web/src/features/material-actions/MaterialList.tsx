"use client";
import { useQuery } from "@tanstack/react-query";
import { useTranslations } from "next-intl";

import { Button } from "@/shared/ui";

import { list } from "./api";
import { useMaterialAction } from "./useMaterialAction";

export function MaterialList({
  panel,
  actor,
}: {
  panel: "invitations" | "trash";
  actor: string;
}) {
  const t = useTranslations("materials"),
    labels = useTranslations("resources");
  const rows = useQuery({
    queryKey: ["materials", actor, panel],
    gcTime: 0,
    queryFn: ({ signal }) => list(panel, signal),
  });
  const change = useMaterialAction();
  if (rows.isPending) return <p role="status">{t("loading")}</p>;
  if (rows.isError)
    return (
      <Button variant="outline" onClick={() => void rows.refetch()}>
        {t("retry")}
      </Button>
    );
  if (!rows.data.length)
    return (
      <p className="text-sm text-muted-foreground">
        {t(panel === "trash" ? "noTrash" : "noInvitations")}
      </p>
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
            {entries.map(({ id, kind, name, contact, incoming }) => (
              <div
                key={kind + id}
                className="flex flex-wrap items-center justify-between gap-2 border-b py-3 last:border-0"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">{name}</p>
                  <p className="truncate text-xs text-muted-foreground">
                    {labels(kind)} {contact}
                  </p>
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
