import type { AccountNotice, BoardCommentNotice } from "@power-paint/contracts";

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

type StandaloneNotice = Omit<AccountNotice, "kind"> & {
  kind:
    | "invitation"
    | "board_reminder"
    | "notebook_reminder"
    | "password_changed"
    | "new_device"
    | "revoked";
};
export type Notice = (
  CommentNotice | AccountNotice | StandaloneNotice | BoardCommentNotice
) & { readUrl: string };

export function noticeHref(item: Notice) {
  if ("page" in item)
    return (
      ROUTES.NOTEBOOK(item.page.notebookId, item.pageId) +
      "#comment-" +
      item.threadId
    );
  if ("board" in item)
    return ROUTES.BOARD(item.boardId) + "#comment-" + item.threadId;
  if (item.kind === "welcome") return ROUTES.DASHBOARD.ROOT;
  if (item.kind === "invitation")
    return ROUTES.DASHBOARD.ROOT + "?panel=invitations";
  if (item.kind === "password_changed" || item.kind === "new_device")
    return ROUTES.SETTINGS;
  if (item.expiresAt) return ROUTES.DASHBOARD.ROOT + "?panel=trash";
  if (!item.target) return;
  if (item.kind === "workspace_access")
    return ROUTES.DASHBOARD.WORKSPACE(item.target.id);
  if (item.kind === "board_access") return ROUTES.BOARD(item.target.id);
  if (item.kind === "notebook_access") return ROUTES.NOTEBOOK(item.target.id);
}

export async function loadInbox(
  signal: AbortSignal,
  send = fetch,
  selection?: Map<string, string[]>,
) {
  const sources = ["notebook-pages", "boards", "notebooks"];
  const results = await Promise.allSettled(
    sources.map(async (source) => {
      const path = "/api/" + source + "/notifications";
      const ids = selection?.get(source);
      if (selection && !ids?.length) return [];
      const response = await send(
        ids ? path + "?ids=" + ids.map(encodeURIComponent).join(",") : path,
        { cache: "no-store", signal },
      );
      if (!response.ok) throw new Error("Cannot load notifications");
      const rows: (CommentNotice | AccountNotice | BoardCommentNotice)[] =
        await response.json();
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
