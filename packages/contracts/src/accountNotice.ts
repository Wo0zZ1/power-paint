export { TRASH_RETENTION_MS } from "@power-paint/db";

type Access = {
  ownerId: string;
  accessLevel: string;
  members: { userId: string; role: string }[];
};

export function accessChanges(before: Access, next: Partial<Access>) {
  const recipients = new Set<string>();
  if (next.accessLevel && next.accessLevel !== before.accessLevel) {
    recipients.add(before.ownerId);
    for (const member of before.members) recipients.add(member.userId);
  }
  if (next.ownerId && next.ownerId !== before.ownerId) {
    recipients.add(before.ownerId);
    recipients.add(next.ownerId);
  }
  if (next.members) {
    const roles = new Map(
      before.members.map(({ userId, role }) => [userId, role]),
    );
    for (const { userId, role } of next.members) {
      if (roles.get(userId) !== role) recipients.add(userId);
      roles.delete(userId);
    }
    for (const id of roles.keys()) recipients.add(id);
  }
  const retained = new Set(
    (next.members ?? before.members).map((m) => m.userId),
  );
  retained.add(next.ownerId ?? before.ownerId);
  return [...recipients].map((recipientId) => ({
    recipientId,
    revoked: !retained.has(recipientId),
  }));
}

export function accessRecipients(before: Access, next: Partial<Access>) {
  return accessChanges(before, next).map((change) => change.recipientId);
}

export type AccountNotice = {
  id: string;
  kind:
    | "welcome"
    | "board_access"
    | "workspace_access"
    | "notebook_access"
    | "board_trash"
    | "notebook_trash"
    | "board_deleted"
    | "notebook_deleted";
  createdAt: string;
  readAt: string | null;
  target: { id: string; name: string } | null;
  trashName: string | null;
  expiresAt: string | null;
};
