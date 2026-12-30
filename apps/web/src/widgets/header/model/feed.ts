import { z } from "zod";

import { loadInbox, type Notice } from "./inbox";

const pageSchema = z.object({
  unread: z.number().int().nonnegative(),
  nextCursor: z.string().nullable(),
  items: z.array(
    z.object({
      id: z.string().min(1),
      kind: z.string(),
      source: z.string(),
      sourceId: z.string().min(1),
      createdAt: z.iso.datetime(),
      readAt: z.iso.datetime().nullable(),
      expiresAt: z.iso.datetime().nullish(),
    }),
  ),
});

function owner(source: string) {
  switch (source) {
    case "notebooks.comment_notification":
      return "notebook-pages";
    case "boards.account_notice":
    case "boards.comment_notification":
      return "boards";
    case "notebooks.account_notice":
      return "notebooks";
  }
}
export async function loadPage(
  signal: AbortSignal,
  unreadOnly: boolean,
  cursor?: string,
  send = fetch,
) {
  const params = new URLSearchParams({ unread: String(unreadOnly) });
  if (cursor) params.set("cursor", cursor);
  const response = await send("/api/notifications/feed?" + params, {
    cache: "no-store",
    signal,
  });
  if (!response.ok) throw new Error("Cannot load notification history");
  const page = pageSchema.parse(await response.json());
  const selection = new Map<string, string[]>();
  for (const item of page.items) {
    const service = owner(item.source);
    if (service)
      selection.set(service, [
        ...(selection.get(service) ?? []),
        item.sourceId,
      ]);
  }
  const details = await loadInbox(signal, send, selection);
  const records = new Map(details.items.map((item) => [item.readUrl, item]));
  const items: Notice[] = [];
  for (const raw of page.items) {
    const { id, createdAt, readAt, kind, sourceId } = raw;
    const source = owner(raw.source);
    const detail = records.get(
      "/api/" +
        source +
        "/notifications/" +
        encodeURIComponent(sourceId) +
        "/read",
    );
    const metadata = {
      id,
      createdAt,
      readAt,
      readUrl: "/api/notifications/" + encodeURIComponent(id) + "/read",
    };
    if (source && !detail) continue;
    if (
      kind === "invitation" ||
      kind === "password_changed" ||
      kind === "new_device" ||
      kind === "revoked" ||
      kind === "board_reminder" ||
      kind === "notebook_reminder"
    ) {
      items.push({
        ...metadata,
        kind,
        target: null,
        trashName:
          detail && "trashName" in detail ? (detail.trashName ?? null) : null,
        expiresAt: raw.expiresAt ?? null,
      });
    } else if (detail) items.push({ ...detail, ...metadata });
  }
  return {
    items,
    failed: details.failed,
    nextCursor: page.nextCursor,
    unread: page.unread,
  };
}

export async function markAsRead(url: string) {
  const response = await fetch(url, { method: "POST", keepalive: true });
  if (!response.ok) throw new Error("Cannot mark notification as read");
}
