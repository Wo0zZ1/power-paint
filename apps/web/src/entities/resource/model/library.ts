import type { ResourceKind } from "@/shared/api/dashboard/resourceQuery";

export type LibraryRef = { kind: ResourceKind; resourceId: string };
export type LibraryRow = LibraryRef & {
  pinned: boolean;
  openedAt: string | null;
};
export type LibraryAction = "save" | "remove" | "pin" | "unpin" | "open";
const base = "/api/users/me/library";

export async function updateLibrary(
  { kind, resourceId }: LibraryRef,
  action: LibraryAction,
  send = fetch,
) {
  const response = await send(base, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ kind, resourceId, action }),
  });
  if (!response.ok) throw new Error("Cannot update personal library");
}

export async function libraryRows(
  list: "favorites" | "history",
  signal: AbortSignal,
): Promise<LibraryRow[]> {
  const response = await fetch(base + "/" + list, {
    cache: "no-store",
    signal,
  });
  if (!response.ok) throw new Error("Cannot load personal library");
  return response.json();
}

export async function historyPage(
  signal: AbortSignal,
  cursor?: string,
  send = fetch,
): Promise<{ items: LibraryRow[]; nextCursor: string | null }> {
  const params = new URLSearchParams();
  if (cursor) params.set("cursor", cursor);
  const response = await send(
    base + "/history" + (params.size ? "?" + params : ""),
    {
      cache: "no-store",
      signal,
    },
  );
  if (!response.ok) throw new Error("Cannot load personal library");
  return response.json();
}

export async function loadLibraryPage<T extends LibraryRef>(
  entries: T[],
  send = fetch,
  signal?: AbortSignal,
) {
  const items = await Promise.all(
    entries.map(async (entry) => {
      const response = await send(
        `/api/${entry.kind}s/${encodeURIComponent(entry.resourceId)}`,
        { cache: "no-store", signal },
      );
      if (response.status === 403 || response.status === 404) return null;
      if (!response.ok) throw new Error("Cannot load saved resource");
      const result = await response.json();
      const name: string = result[entry.kind].name;
      return { ...entry, name };
    }),
  );
  return items.filter((item) => item !== null);
}
