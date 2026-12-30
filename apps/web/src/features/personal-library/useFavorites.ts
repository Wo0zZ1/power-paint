"use client";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { toast } from "sonner";

import {
  updateLibrary,
  type LibraryAction,
  type LibraryRef,
} from "@/entities/resource/model/library";
import { useLibraryRows } from "@/entities/resource/model/queries";
import { libraryKeys } from "@/entities/resource/model/queryKeys";

export function useFavorites(actor: string) {
  const client = useQueryClient();
  const t = useTranslations("library");
  const rows = useLibraryRows(actor, "favorites");
  const change = useMutation({
    mutationFn: ({
      target,
      action,
    }: {
      target: LibraryRef;
      action: LibraryAction;
    }) => updateLibrary(target, action),
    onSuccess: () =>
      client.invalidateQueries({
        queryKey: libraryKeys.list(actor, "favorites"),
      }),
    onError: () => toast.error(t("error")),
  });
  return { rows, change };
}
