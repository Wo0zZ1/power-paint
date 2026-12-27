"use client";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { toast } from "sonner";

import {
  libraryRows,
  updateLibrary,
  type LibraryAction,
  type LibraryRef,
} from "@/entities/resource/model/library";

export function useFavorites(actor: string) {
  const client = useQueryClient();
  const t = useTranslations("library");
  const key = ["library", actor, "favorites"];
  const rows = useQuery({
    queryKey: key,
    queryFn: ({ signal }) => libraryRows("favorites", signal),
    staleTime: 30000,
  });
  const change = useMutation({
    mutationFn: ({
      target,
      action,
    }: {
      target: LibraryRef;
      action: LibraryAction;
    }) => updateLibrary(target, action),
    onSuccess: () => client.invalidateQueries({ queryKey: key }),
    onError: () => toast.error(t("error")),
  });
  return { rows, change };
}
