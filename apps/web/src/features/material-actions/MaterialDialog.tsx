"use client";
import { useTranslations } from "next-intl";
import { useState } from "react";

import { useDebounce } from "@/shared/lib/hooks";
import {
  Button,
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/shared/ui";

import type { Material } from "./api";
import { useMaterialChoices } from "./model/queries";
import { useMaterialAction } from "./useMaterialAction";

export function MaterialDialog({
  target,
  actor,
  mode,
  close,
}: {
  target: Material & { workspaceId: string; name: string };
  actor: string;
  mode: "invite" | "move";
  close: () => void;
}) {
  const t = useTranslations("materials");
  const change = useMaterialAction();
  const [value, setValue] = useState("");
  const [query, setQuery] = useState("");
  const term = useDebounce(query.trim(), 500);
  const { areas, users } = useMaterialChoices(actor, mode, term);
  const active = mode === "invite" ? users : areas;
  const choices =
    mode === "invite"
      ? query.trim() === term
        ? users.data?.filter((person) => person.id !== actor)
        : []
      : areas.data?.filter((area) => area.id !== target.workspaceId);
  const selected = choices?.some((row) => row.id === value);
  const { kind, id } = target;
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) close();
      }}
    >
      <DialogContent
        className="max-h-[90dvh] overflow-y-auto"
        SRCloseText={t("close")}
      >
        <DialogTitle className="truncate pr-6">
          {t(mode)} · {target.name}
        </DialogTitle>
        <DialogDescription>
          {t(mode === "move" ? "warning" : "viewer")}
        </DialogDescription>
        {mode === "invite" && (
          <Input
            placeholder={t("person")}
            aria-label={t("person")}
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setValue("");
            }}
          />
        )}
        {active.isError ? (
          <Button variant="outline" onClick={() => void active.refetch()}>
            {t("retry")}
          </Button>
        ) : active.isFetching ? (
          <p role="status">{t("loading")}</p>
        ) : mode === "move" ? (
          <Select value={value} onValueChange={setValue}>
            <SelectTrigger className="w-full" aria-label={t("area")}>
              <SelectValue placeholder={t("area")} />
            </SelectTrigger>
            <SelectContent>
              {choices?.map((row) => (
                <SelectItem key={row.id} value={row.id}>
                  {row.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        ) : (
          <div className="max-h-52 overflow-auto">
            {choices?.map((row) => (
              <Button
                type="button"
                key={row.id}
                className="w-full justify-start"
                aria-pressed={row.id === value}
                variant={row.id === value ? "secondary" : "ghost"}
                onClick={() => setValue(row.id)}
              >
                {row.name}
              </Button>
            ))}
          </div>
        )}
        {choices?.length === 0 &&
          (mode === "move" || (term && term === query.trim())) && (
            <p className="text-sm text-muted-foreground">
              {t(mode === "move" ? "noAreas" : "noPeople")}
            </p>
          )}
        <Button
          disabled={!selected || change.isPending || active.isError}
          onClick={() =>
            change.mutate(
              mode === "move"
                ? { kind, id, type: "move", workspaceId: value }
                : { kind, id, type: "invite", recipientId: value },
              { onSuccess: close },
            )
          }
        >
          {t(mode)}
        </Button>
      </DialogContent>
    </Dialog>
  );
}
