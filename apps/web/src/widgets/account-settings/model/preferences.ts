import type { NotificationPreferences } from "@power-paint/contracts";

export type Preferences = { mentions: boolean; replies: boolean };
export async function preferences(
  data?: Preferences,
  send = fetch,
  signal?: AbortSignal,
): Promise<Preferences> {
  const response = await send("/api/notebook-pages/notifications/preferences", {
    cache: "no-store",
    signal,
    ...(data && {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    }),
  });
  if (!response.ok) throw new Error("Cannot access notification settings");
  return data ?? response.json();
}

async function notificationPreferences(
  data?: NotificationPreferences,
  send = fetch,
  signal?: AbortSignal,
): Promise<NotificationPreferences> {
  const response = await send("/api/notifications/preferences", {
    cache: "no-store",
    signal,
    ...(data && {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    }),
  });
  if (!response.ok)
    throw new Error(
      data
        ? "Cannot save notification preferences"
        : "Cannot load notification preferences",
    );
  return data ?? response.json();
}

function mergeLegacyPreferences(
  current: NotificationPreferences,
  legacy: Preferences,
): NotificationPreferences {
  return {
    ...current,
    mentions: {
      inApp: current.mentions.inApp && legacy.mentions,
      email: current.mentions.email && legacy.mentions,
    },
    replies: {
      inApp: current.replies.inApp && legacy.replies,
      email: current.replies.email && legacy.replies,
    },
  };
}

export async function loadNotificationPreferences(
  send = fetch,
  signal?: AbortSignal,
): Promise<NotificationPreferences> {
  const [current, legacy] = await Promise.all([
    notificationPreferences(undefined, send, signal),
    preferences(undefined, send, signal),
  ]);
  return mergeLegacyPreferences(current, legacy);
}

export async function saveNotificationPreferences(
  data: NotificationPreferences,
  send = fetch,
): Promise<NotificationPreferences> {
  const current = await notificationPreferences(data, send);
  const legacy = await preferences(
    {
      mentions: data.mentions.inApp || data.mentions.email,
      replies: data.replies.inApp || data.replies.email,
    },
    send,
  );
  return mergeLegacyPreferences(current, legacy);
}
