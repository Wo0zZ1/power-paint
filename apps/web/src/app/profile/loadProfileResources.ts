import type {
  WorkspacesPage,
  WorkspaceWithAccess,
} from "@power-paint/contracts";

import {
  resourceData,
  type RecentResource,
  type ResourcePage,
} from "@/entities/resource/model/types";

function includesUser(
  row: { ownerId: string; members: { userId: string }[] },
  id: string,
) {
  return (
    row.ownerId === id || row.members.some((member) => member.userId === id)
  );
}

export async function profileResources(
  viewer: string | undefined,
  profile: string,
  loadAreas: (cursor?: string) => Promise<WorkspacesPage>,
  loadRecent: (cursor?: string) => Promise<ResourcePage>,
) {
  if (!viewer) return null;
  const workspaces: WorkspaceWithAccess[] = [];
  const recent: RecentResource[] = [];
  const areas = new Map<string, WorkspaceWithAccess["workspace"]>();
  let cursor: string | undefined;
  do {
    const page = await loadAreas(cursor);
    for (const item of page.items) {
      const area = item.workspace;
      if (area.type === "personal") continue;
      areas.set(area.id, area);
      if (includesUser(area, viewer) && includesUser(area, profile))
        workspaces.push(item);
    }
    cursor = page.nextCursor ?? undefined;
  } while (cursor);
  do {
    const page = await loadRecent(cursor);
    for (const item of page.items) {
      const row = resourceData(item);
      const area = areas.get(row.workspaceId);
      const involved = (id: string) =>
        includesUser(row, id) || (area && includesUser(area, id));
      if (involved(viewer) && involved(profile)) recent.push(item);
      if (recent.length === 6) break;
    }
    cursor = page.nextCursor ?? undefined;
  } while (cursor && recent.length < 6);
  return { workspaces, recent };
}
