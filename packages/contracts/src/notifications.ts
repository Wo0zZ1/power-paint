import { z } from "zod";

export const notificationLookupSchema = z.object({
  ids: z
    .string()
    .max(1849)
    .transform((value) => value.split(","))
    .pipe(z.array(z.guid()).max(50))
    .optional(),
});

export const notificationKinds = [
  "invitation",
  "access",
  "revoked",
  "mention",
  "reply",
  "board_reminder",
  "notebook_reminder",
  "board_deleted",
  "notebook_deleted",
  "password_changed",
  "new_device",
] as const;
export type NotificationKind = (typeof notificationKinds)[number];
export type BoardCommentNotice = {
  id: string;
  kind: "mention" | "reply";
  createdAt: string;
  readAt: string | null;
  boardId: string;
  threadId: string;
  board: { name: string };
  target?: null;
  trashName?: null;
};

export const notificationChannels = [
  "invitations",
  "revocations",
  "access",
  "mentions",
  "replies",
  "trash",
] as const;
export type NotificationChannel = (typeof notificationChannels)[number];

const channel = z.strictObject({ inApp: z.boolean(), email: z.boolean() });
export const notificationPreferencesSchema = z.strictObject({
  invitations: channel,
  revocations: channel,
  access: channel,
  mentions: channel,
  replies: channel,
  trash: channel,
});
export type NotificationPreferences = z.infer<
  typeof notificationPreferencesSchema
>;
export const defaultNotificationPreferences: NotificationPreferences = {
  invitations: { inApp: true, email: true },
  revocations: { inApp: true, email: true },
  access: { inApp: true, email: false },
  mentions: { inApp: true, email: false },
  replies: { inApp: true, email: false },
  trash: { inApp: true, email: true },
};

export const notificationCategory: Record<
  NotificationKind,
  NotificationChannel | null
> = {
  invitation: "invitations",
  revoked: "revocations",
  access: "access",
  mention: "mentions",
  reply: "replies",
  board_reminder: "trash",
  notebook_reminder: "trash",
  board_deleted: "trash",
  notebook_deleted: "trash",
  password_changed: null,
  new_device: null,
};
