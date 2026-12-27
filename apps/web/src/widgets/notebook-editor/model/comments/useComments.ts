"use client";

import { useCallback, useEffect, useState } from "react";
import * as Y from "yjs";

import type { CollaborationUser } from "@/shared/lib/collaboration/types";

import type { RelativeAnchor } from "./commentAnchors";
import { commentTextSchema, type CommentThread } from "./commentSchema";
import { notifyComment } from "./notifyComment";

const message = (text: string, author: CollaborationUser) => {
  const result = new Y.Map<unknown>();
  result.set("id", crypto.randomUUID());
  result.set("text", text);
  result.set("author", author);
  result.set("createdAt", Date.now());
  return result;
};

export const useComments = ({
  document,
  pageId,
  user,
  canEdit,
  online,
}: {
  document: Y.Doc;
  pageId: string;
  user: CollaborationUser;
  canEdit: boolean;
  online: boolean;
}) => {
  const [threads, setThreads] = useState<CommentThread[]>([]);
  const canComment = online && canEdit && user.id !== null;

  useEffect(() => {
    const root = document.getMap<Y.Map<unknown>>("comments");
    const update = () => {
      const next = root.toJSON() as Record<string, CommentThread>;
      setThreads(Object.values(next).sort((a, b) => a.createdAt - b.createdAt));
    };
    update();
    root.observeDeep(update);
    return () => root.unobserveDeep(update);
  }, [document]);

  const createThread = useCallback(
    ({ text, anchor }: { text: string; anchor: RelativeAnchor | null }) => {
      const parsed = commentTextSchema.safeParse(text);
      if (!canComment || !parsed.success) return null;
      const id = crypto.randomUUID();
      const first = message(parsed.data, user);
      document.transact(() => {
        const thread = new Y.Map<unknown>();
        const messages = new Y.Array<Y.Map<unknown>>();
        messages.push([first]);
        thread.set("id", id);
        thread.set("pageId", pageId);
        thread.set("anchor", anchor);
        thread.set("messages", messages);
        thread.set("createdAt", Date.now());
        thread.set("resolvedAt", null);
        thread.set("resolvedBy", null);
        document.getMap<Y.Map<unknown>>("comments").set(id, thread);
      });
      if (parsed.data.includes("@"))
        void notifyComment(pageId, id, String(first.get("id")));
      return id;
    },
    [canComment, document, pageId, user],
  );

  const reply = useCallback(
    (threadId: string, text: string) => {
      const parsed = commentTextSchema.safeParse(text);
      if (!canComment || !parsed.success) return false;
      const thread = document.getMap<Y.Map<unknown>>("comments").get(threadId);
      if (!thread || thread.get("resolvedAt")) return false;
      const messages = thread.get("messages");
      if (!(messages instanceof Y.Array)) return false;
      const next = message(parsed.data, user);
      messages.push([next]);
      void notifyComment(pageId, threadId, String(next.get("id")));
      return true;
    },
    [canComment, document, pageId, user],
  );

  const setResolved = useCallback(
    (threadId: string, resolved: boolean) => {
      if (!canComment) return false;
      const thread = document.getMap<Y.Map<unknown>>("comments").get(threadId);
      if (!thread) return false;
      thread.set("resolvedAt", resolved ? Date.now() : null);
      thread.set("resolvedBy", resolved ? user : null);
      return true;
    },
    [canComment, document, user],
  );

  return {
    pageId,
    threads,
    canComment,
    signInRequired: user.id === null,
    createThread,
    reply,
    setResolved,
  };
};
