import { useInfiniteQuery, useQuery } from "@tanstack/react-query";

import {
  historyPage,
  libraryRows,
  loadLibraryPage,
  type LibraryRow,
} from "./library";
import { libraryKeys } from "./queryKeys";

export function useLibraryRows(
  actor: string,
  list: "favorites" | "history",
  enabled = true,
) {
  return useQuery({
    queryKey: libraryKeys.list(actor, list),
    queryFn: ({ signal }) => libraryRows(list, signal),
    staleTime: list === "favorites" ? 30000 : 0,
    enabled,
  });
}

export function useLibraryHistory(actor: string, enabled = true) {
  return useInfiniteQuery({
    queryKey: libraryKeys.list(actor, "history"),
    queryFn: ({ signal, pageParam }) => historyPage(signal, pageParam),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (page) => page.nextCursor ?? undefined,
    enabled,
  });
}

export function useLibraryNames(
  actor: string,
  list: "favorites" | "history",
  entries?: LibraryRow[],
) {
  return useQuery({
    queryKey: libraryKeys.names(actor, list, entries),
    enabled: Boolean(entries),
    gcTime: 0,
    queryFn: ({ signal }) => loadLibraryPage(entries ?? [], fetch, signal),
  });
}
