import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";

import { preferences, type Preferences } from "./preferences";

export const notificationSettingsKeys = {
  all: ["notification-settings"] as const,
  detail: (actor: string) => [...notificationSettingsKeys.all, actor] as const,
};

export function useNotificationSettings(actor: string) {
  const client = useQueryClient();
  const key = notificationSettingsKeys.detail(actor);
  const query = useQuery({
    queryKey: key,
    queryFn: ({ signal }) => preferences(undefined, fetch, signal),
  });
  const change = useMutation({
    mutationFn: (data: Preferences) => preferences(data),
    onSuccess: (data) => {
      client.setQueryData(key, data);
    },
  });
  return { query, change };
}
