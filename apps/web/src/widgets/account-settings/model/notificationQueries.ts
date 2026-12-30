import type { NotificationPreferences } from "@power-paint/contracts";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";

import { inboxKeys } from "@/shared/api/queryKeys";

import {
  loadNotificationPreferences,
  saveNotificationPreferences,
} from "./preferences";

export const notificationSettingsKeys = {
  all: ["notification-settings"] as const,
  detail: (actor: string) => [...notificationSettingsKeys.all, actor] as const,
};

export function useNotificationSettings(actor: string) {
  const client = useQueryClient();
  const key = notificationSettingsKeys.detail(actor);
  const query = useQuery({
    queryKey: key,
    queryFn: ({ signal }) => loadNotificationPreferences(fetch, signal),
  });
  const change = useMutation({
    mutationFn: (data: NotificationPreferences) =>
      saveNotificationPreferences(data),
    onSuccess: async (data) => {
      client.setQueryData(key, data);
      await client.invalidateQueries({ queryKey: inboxKeys.actor(actor) });
    },
  });
  return { query, change };
}
