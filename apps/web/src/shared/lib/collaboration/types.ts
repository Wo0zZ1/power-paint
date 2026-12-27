import type { SessionUser } from "@power-paint/contracts";

export type CollaborationUser = {
  name: string[];
  color: string;
  image: string | null;
  id: SessionUser["id"] | null;
};

export type AwarenessActivity = {
  resourceId: string;
  pageId?: string;
  blockId: string | null;
  source: "focus" | "pointer" | "scroll";
  updatedAt: number;
};

export type CollaborationAwarenessState<TCursor = unknown> = {
  user: CollaborationUser;
  cursor?: TCursor | null;
  activity?: AwarenessActivity | null;
};

export type CollaborationAwarenessMap<TCursor = unknown> = Map<
  number,
  CollaborationAwarenessState<TCursor>
>;
