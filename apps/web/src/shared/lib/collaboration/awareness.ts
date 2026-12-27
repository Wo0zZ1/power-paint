import { PRESENCE_STALE_MS } from "@/shared/constants";

import type { CollaborationAwarenessMap } from "./types";

export const filterBlockPresence = <TCursor>({
  states,
  clientId,
  resourceId,
  pageId,
  blockId,
  now,
}: {
  states: CollaborationAwarenessMap<TCursor>;
  clientId: number;
  resourceId: string;
  pageId: string;
  blockId: string;
  now: number;
}) =>
  new Map(
    Array.from(states).filter(([id, state]) => {
      const activity = state.activity;
      if (id === clientId || !activity) return false;
      return (
        activity.resourceId === resourceId &&
        activity.pageId === pageId &&
        activity.blockId === blockId &&
        now - activity.updatedAt < PRESENCE_STALE_MS
      );
    }),
  );
