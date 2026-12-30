import * as Y from "yjs";
import { z } from "zod";

import type { CollaborationUser } from "@/shared/lib/collaboration/types";

const textSchema = z.string().trim().min(1).max(2000);
const pointSchema = z.object({
  x: z.number().finite(),
  y: z.number().finite(),
});
const userSchema = z.object({
  id: z.guid().nullable(),
  name: z.array(z.string()),
  color: z.string(),
  image: z.string().nullable(),
});
const threadSchema = z.object({
  id: z.guid(),
  boardId: z.guid(),
  point: pointSchema,
  messages: z.array(
    z.object({
      id: z.guid(),
      text: z.string(),
      author: userSchema,
      createdAt: z.number(),
    }),
  ),
  createdAt: z.number(),
  resolvedAt: z.number().nullable(),
  resolvedBy: userSchema.nullable(),
});

export type BoardCommentPoint = z.infer<typeof pointSchema>;
export type BoardCommentThread = z.infer<typeof threadSchema>;
type Writer = {
  text: string;
  user: CollaborationUser;
  canComment: boolean;
};

function comments(document: Y.Doc) {
  return document.getMap<Y.Map<unknown>>("comments");
}

function message(text: string, user: CollaborationUser) {
  const result = new Y.Map<unknown>();
  result.set("id", crypto.randomUUID());
  result.set("text", text);
  result.set("author", user);
  result.set("createdAt", Date.now());
  return result;
}

export function readBoardComments(document: Y.Doc): BoardCommentThread[] {
  return Object.values(comments(document).toJSON())
    .flatMap((value) => {
      const result = threadSchema.safeParse(value);
      return result.success ? [result.data] : [];
    })
    .sort((a, b) => a.createdAt - b.createdAt || a.id.localeCompare(b.id));
}

export function observeBoardComments(
  document: Y.Doc,
  listener: (threads: BoardCommentThread[]) => void,
) {
  const root = comments(document);
  const update = () => listener(readBoardComments(document));
  root.observeDeep(update);
  return () => root.unobserveDeep(update);
}

export function createBoardComment(
  document: Y.Doc,
  {
    boardId,
    point,
    text,
    user,
    canComment,
  }: Writer & { boardId: string; point: BoardCommentPoint },
) {
  const validText = textSchema.safeParse(text);
  const validPoint = pointSchema.safeParse(point);
  if (!canComment || !user.id || !validText.success || !validPoint.success)
    return null;

  const id = crypto.randomUUID();
  document.transact(() => {
    const thread = new Y.Map<unknown>();
    const messages = new Y.Array<Y.Map<unknown>>();
    messages.push([message(validText.data, user)]);
    thread.set("id", id);
    thread.set("boardId", boardId);
    thread.set("point", validPoint.data);
    thread.set("messages", messages);
    thread.set("createdAt", Date.now());
    thread.set("resolvedAt", null);
    thread.set("resolvedBy", null);
    comments(document).set(id, thread);
  });
  return id;
}

export function replyBoardComment(
  document: Y.Doc,
  { threadId, text, user, canComment }: Writer & { threadId: string },
) {
  const parsed = textSchema.safeParse(text);
  if (!canComment || !user.id || !parsed.success) return false;

  const thread = comments(document).get(threadId);
  if (!thread || thread.get("resolvedAt") !== null) return false;
  const messages = thread.get("messages");
  if (!(messages instanceof Y.Array)) return false;
  messages.push([message(parsed.data, user)]);
  return true;
}

export function setBoardCommentResolved(
  document: Y.Doc,
  {
    threadId,
    resolved,
    user,
    canComment,
  }: {
    threadId: string;
    resolved: boolean;
    user: CollaborationUser;
    canComment: boolean;
  },
) {
  if (!canComment || !user.id) return false;
  const thread = comments(document).get(threadId);
  if (!thread) return false;

  thread.set("resolvedAt", resolved ? Date.now() : null);
  thread.set("resolvedBy", resolved ? user : null);
  return true;
}
