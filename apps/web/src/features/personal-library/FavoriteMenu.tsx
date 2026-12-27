"use client";
import { useTranslations } from "next-intl";

import { DropdownMenuItem } from "@/shared/ui";

import type { LibraryRef } from "@/entities/resource/model/library";
import { favoriteActions } from "@/entities/resource/model/personal";

import { useFavorites } from "./useFavorites";

export function FavoriteMenu({
  actor,
  target,
}: {
  actor: string;
  target: LibraryRef;
}) {
  const { rows, change } = useFavorites(actor);
  const t = useTranslations("library");
  if (rows.isError)
    return (
      <DropdownMenuItem onSelect={() => void rows.refetch()}>
        {t("retry")}
      </DropdownMenuItem>
    );
  if (!rows.data)
    return <DropdownMenuItem disabled>{t("loading")}</DropdownMenuItem>;
  return favoriteActions(rows.data, target).map((action) => (
    <DropdownMenuItem
      key={action}
      disabled={change.isPending}
      onSelect={() => change.mutate({ target, action })}
    >
      {t(action)}
    </DropdownMenuItem>
  ));
}
