"use client";

import type { Editor } from "@tiptap/core";
import { useTranslations } from "next-intl";

import { getParsedUsername } from "@/shared/lib/utils";
import { Button, UserAvatar } from "@/shared/ui";

import { resolveCommentAnchor } from "../../model/comments/commentAnchors";
import type { CommentThread as CommentThreadType } from "../../model/comments/commentSchema";
import type { useComments } from "../../model/comments/useComments";

import { CommentComposer } from "./CommentComposer";

export function CommentThread({
  thread,
  comments,
  editor,
}: {
  thread: CommentThreadType;
  comments: ReturnType<typeof useComments>;
  editor: Editor;
}) {
  const t = useTranslations();
  const guestT = useTranslations("guestNameParts");
  const orphan = thread.anchor && !resolveCommentAnchor(editor, thread.anchor);

  return (
    <article
      id={"comment-" + thread.id}
      className="target:ring-2 target:ring-ring rounded-lg border p-3"
    >
      {thread.anchor && (
        <blockquote className="mb-3 border-l-2 pl-2 text-sm text-muted-foreground">
          {orphan && <strong className="block">{t("deletedFragment")}</strong>}
          {thread.anchor.originalText}
        </blockquote>
      )}
      {thread.messages.map((message) => {
        const name = getParsedUsername(
          message.author.name,
          message.author.id === null,
          guestT,
        );
        return (
          <div key={message.id} className="mb-3 flex gap-2">
            <UserAvatar
              src={message.author.image}
              fallback={name}
              className="size-7"
            />
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-xs">
                <strong>{name}</strong>
                <time
                  className="text-muted-foreground"
                  dateTime={new Date(message.createdAt).toISOString()}
                >
                  {new Date(message.createdAt).toLocaleTimeString()}
                </time>
              </div>
              <p className="whitespace-pre-wrap break-words text-sm">
                {message.text}
              </p>
            </div>
          </div>
        );
      })}
      {comments.canComment && !thread.resolvedAt && (
        <CommentComposer
          pageId={comments.pageId}
          label={t("reply")}
          onSubmit={(text) => comments.reply(thread.id, text)}
        />
      )}
      {comments.canComment && (
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={() => comments.setResolved(thread.id, !thread.resolvedAt)}
        >
          {thread.resolvedAt ? t("reopen") : t("resolve")}
        </Button>
      )}
    </article>
  );
}
