import type { LibraryRow } from "./library";

type List = "favorites" | "history";
export const libraryKeys = {
  all: ["library"] as const,
  list: (actor: string, list: List) =>
    [...libraryKeys.all, actor, list] as const,
  names: (actor: string, list: List, entries?: readonly LibraryRow[]) =>
    [
      ...libraryKeys.list(actor, list),
      "names",
      entries?.map(({ kind, resourceId, pinned, openedAt }) => ({
        kind,
        resourceId,
        pinned,
        openedAt,
      })),
    ] as const,
};
