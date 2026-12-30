import type { WorkspaceType } from "@power-paint/db";

export const inboxKeys = {
  all: ["inbox"] as const,
  actor: (actor: string) => [...inboxKeys.all, actor] as const,
  list: (actor: string, unread: boolean) =>
    [...inboxKeys.actor(actor), unread] as const,
};

// Изменения досок и тетрадей обновляют также рабочие области и главную.
export const workspacesKeys = {
  all: ["workspaces"] as const,
  detail: (workspaceId: string) =>
    [...workspacesKeys.all, "detail", workspaceId] as const,
  list: ({
    type,
    limit,
    manageable,
  }: {
    type?: WorkspaceType;
    limit?: number;
    manageable?: boolean;
  }) => [...workspacesKeys.all, "list", { type, limit, manageable }] as const,
  infinite: (type?: WorkspaceType) =>
    [...workspacesKeys.all, "infinite", { type }] as const,
  activity: (workspaceId: string, actorId: string) =>
    [...workspacesKeys.all, "activity", workspaceId, actorId] as const,
};

export type DashboardSection = "recent" | "boards" | "notebooks" | "workspaces";

export const dashboardKeys = {
  all: ["dashboard"] as const,
  section: (section: DashboardSection, params: string) =>
    [...dashboardKeys.all, section, params] as const,
};
