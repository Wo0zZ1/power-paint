import * as Y from "yjs";
import { z } from "zod";

const threadSchema = z.object({
  boardId: z.guid(),
  point: z.object({ x: z.number().finite(), y: z.number().finite() }),
  messages: z.array(
    z.object({
      id: z.guid(),
      text: z.string().min(1).max(2000),
      author: z.object({ id: z.guid().nullable() }),
      createdAt: z.number(),
    }),
  ),
  resolvedAt: z.number().nullable(),
});

export class BoardCommentError extends Error {
  constructor(readonly status: 403 | 409) {
    super("Board comment is not available");
  }
}

export function readBoardComment(
  state: Uint8Array,
  {
    boardId,
    threadId,
    messageId,
    actor,
  }: {
    boardId: string;
    threadId: string;
    messageId: string;
    actor: string | null;
  },
) {
  if (!actor || !z.guid().safeParse(actor).success)
    throw new BoardCommentError(403);

  const document = new Y.Doc();
  try {
    Y.applyUpdate(document, state);
    const parsed = threadSchema.safeParse(
      document.getMap("comments").toJSON()[threadId],
    );
    if (
      !parsed.success ||
      parsed.data.boardId !== boardId ||
      parsed.data.resolvedAt !== null
    )
      throw new BoardCommentError(409);

    const { messages } = parsed.data;
    const index = messages.findIndex((message) => message.id === messageId);
    const current = messages[index];
    if (!current) throw new BoardCommentError(409);
    if (current.author.id !== actor) throw new BoardCommentError(403);

    return {
      text: current.text,
      participantIds: [
        ...new Set(
          messages
            .slice(0, index)
            .flatMap((message) =>
              message.author.id ? [message.author.id] : [],
            ),
        ),
      ],
    };
  } finally {
    document.destroy();
  }
}
