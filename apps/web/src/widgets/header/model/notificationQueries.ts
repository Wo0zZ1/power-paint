import {
  useInfiniteQuery,
  useMutation,
  useQueryClient,
} from "@tanstack/react-query";

import { inboxKeys } from "@/shared/api/queryKeys";

import { loadPage, markAsRead } from "./feed";
export function useInbox(actor: string, unread: boolean) {
  const client = useQueryClient();
  const query = useInfiniteQuery({
    queryKey: inboxKeys.list(actor, unread),
    initialPageParam: undefined as string | undefined,
    queryFn: ({ signal, pageParam }) => loadPage(signal, unread, pageParam),
    getNextPageParam: (page) => page.nextCursor ?? undefined,
    refetchInterval: 60000,
    gcTime: 0,
    retry: false,
  });
  const change = useMutation({
    mutationFn: markAsRead,
    onSuccess: () =>
      client.invalidateQueries({ queryKey: inboxKeys.actor(actor) }),
  });
  return { query, change };
}
