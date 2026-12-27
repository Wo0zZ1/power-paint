import { z } from "zod";

import type { CollaborationUser } from "@/shared/lib/collaboration/types";

import type { RelativeAnchor } from "./commentAnchors";

export const commentTextSchema = z.string().trim().min(1).max(2000);

export type CommentMessage = {
  id: string;
  text: string;
  author: CollaborationUser;
  createdAt: number;
};

export type CommentThread = {
  id: string;
  pageId: string;
  anchor: RelativeAnchor | null;
  messages: CommentMessage[];
  createdAt: number;
  resolvedAt: number | null;
  resolvedBy: CollaborationUser | null;
};
