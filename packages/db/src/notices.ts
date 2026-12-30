import type { PrismaClient } from "./generated";
import { TRASH_RETENTION_MS } from "./index";

type Service = "boards" | "notebooks";

export async function accountNotices(
  client: PrismaClient,
  service: Service,
  recipientId: string,
  ids?: string[],
) {
  const identity = {
    id: true,
    name: true,
    ownerId: true,
    members: {
      where: { userId: recipientId },
      select: { userId: true },
      take: 1,
    },
  } as const;
  const select = {
    id: true,
    kind: true,
    createdAt: true,
    readAt: true,
    resource: {
      select: { ...identity, trash: { select: { deletedAt: true } } },
    },
    trash: {
      select: {
        deletedAt: true,
        resource: { select: { name: true, ownerId: true } },
      },
    },
  } as const;
  const query = {
    where: { recipientId, ...(ids && { id: { in: ids } }) },
    orderBy: [{ createdAt: "desc" as const }, { id: "desc" as const }],
    take: 50,
  };
  const rows =
    service === "boards"
      ? await client.boardNotice.findMany({
          ...query,
          select: { ...select, workspace: { select: identity } },
        })
      : (await client.notebookNotice.findMany({ ...query, select })).map(
          (row) => ({ ...row, workspace: null }),
        );

  return rows.map((row) => {
    const { id, kind, createdAt, readAt, trash, resource } = row;
    const target = row.workspace ?? resource;
    const visible =
      target &&
      !resource?.trash &&
      (target.ownerId === recipientId || target.members.length > 0);
    const expiresAt = trash
      ? new Date(trash.deletedAt.getTime() + TRASH_RETENTION_MS)
      : null;
    return {
      id,
      kind,
      createdAt,
      readAt,
      expiresAt,
      trashName:
        trash?.resource.ownerId === recipientId ? trash.resource.name : null,
      target: visible ? { id: target.id, name: target.name } : null,
    };
  });
}

export async function markNoticeRead(
  client: PrismaClient,
  service: Service,
  recipientId: string,
  id: string,
) {
  const query = {
    where: { id, recipientId, readAt: null },
    data: { readAt: new Date() },
  };
  if (service === "boards") await client.boardNotice.updateMany(query);
  else await client.notebookNotice.updateMany(query);
}
