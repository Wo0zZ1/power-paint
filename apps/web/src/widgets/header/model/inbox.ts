import type { AccountNotice } from "@power-paint/contracts";

import { ROUTES } from "@/shared/config";

type CommentNotice = {
  id: string;
  kind: "reply" | "mention";
  createdAt: string;
  readAt: string | null;
  pageId: string;
  threadId: string;
  page: { title: string; notebookId: string };
};

export type Notice = (CommentNotice | AccountNotice) & { readUrl: string };

export function noticeHref(item: Notice) {
  if ("page" in item)
    return (
      ROUTES.NOTEBOOK(item.page.notebookId, item.pageId) +
      "#comment-" +
      item.threadId
    );
  if (item.kind === "welcome") return ROUTES.DASHBOARD.ROOT;
  if (!item.target) return;
  if (item.kind === "workspace_access")
    return ROUTES.DASHBOARD.WORKSPACE(item.target.id);
  if (item.kind === "board_access") return ROUTES.BOARD(item.target.id);
  if (item.kind === "notebook_access") return ROUTES.NOTEBOOK(item.target.id);
}

export async function loadInbox(signal: AbortSignal, send = fetch) {
  const sources = ["notebook-pages", "boards", "notebooks"];
  const results = await Promise.allSettled(
    sources.map(async (source) => {
      const path = "/api/" + source + "/notifications";
      const response = await send(path, { cache: "no-store", signal });
      if (!response.ok) throw new Error("Cannot load notifications");
      const rows: (CommentNotice | AccountNotice)[] = await response.json();
      return rows.map((row) => ({
        ...row,
        readUrl: path + "/" + encodeURIComponent(row.id) + "/read",
      }));
    }),
  );
  const items = results.flatMap((result) =>
    result.status === "fulfilled" ? result.value : [],
  );
  items.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return {
    items,
    failed: results.some((result) => result.status === "rejected"),
  };
}
