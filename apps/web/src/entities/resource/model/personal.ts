import type { LibraryRef, LibraryRow } from "./library";

export function favoriteActions(rows: LibraryRow[], target: LibraryRef) {
  const saved = rows.find(
    (row) => row.kind === target.kind && row.resourceId === target.resourceId,
  );
  return [saved ? "remove" : "save", saved?.pinned ? "unpin" : "pin"] as const;
}
