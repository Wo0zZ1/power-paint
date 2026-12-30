import {
  defaultNotificationPreferences,
  notificationCategory,
  notificationPreferencesSchema,
  type NotificationKind,
} from "@power-paint/contracts";
import type { Pool } from "pg";

export function emailEnabled(kind: NotificationKind, raw: unknown) {
  const category = notificationCategory[kind];
  if (category === null) return true;
  return notificationPreferencesSchema.parse(
    raw ?? defaultNotificationPreferences,
  )[category].email;
}

export async function preferences(db: Pool, actor: string) {
  const {
    rows: [row],
  } = await db.query(
    "SELECT settings FROM notifications.preference WHERE user_id=$1",
    [actor],
  );
  return notificationPreferencesSchema.parse(
    row?.settings ?? defaultNotificationPreferences,
  );
}
