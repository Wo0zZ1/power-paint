import { loadPage } from "./feed";
import { noticeHref } from "./inbox";

test("центр не возвращает текст отозванной страницы и использует идентификатор события для прочтения", async () => {
  const send = jest
    .fn()
    .mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        items: [
          {
            id: "mail",
            source: "notebooks.comment_notification",
            sourceId: "comment",
            kind: "reply",
            createdAt: "2026-01-05T00:00:00.000Z",
            readAt: null,
          },
          {
            id: "invite",
            source: "boards.board_invitation",
            sourceId: "i",
            kind: "invitation",
            createdAt: "2026-01-04T00:00:00.000Z",
            readAt: null,
          },
        ],
        nextCursor: "next",
        unread: 2,
      }),
    })
    .mockResolvedValue({ ok: true, json: async () => [] });
  const result = await loadPage(
    new AbortController().signal,
    true,
    undefined,
    send,
  );
  expect(result.items.map((item) => item.readUrl)).toEqual([
    "/api/notifications/invite/read",
  ]);
  expect(result.nextCursor).toBe("next");
  expect(send.mock.calls[0][0]).toContain("unread=true");
  expect(send.mock.calls[1][0]).toContain("ids=comment");
});

test("Комментарий доски получает свой anchor, а запись без доступа скрывается", async () => {
  const createdAt = "2026-01-05T00:00:00.000Z";
  const send = jest
    .fn()
    .mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        items: [
          {
            id: "delivery",
            source: "boards.comment_notification",
            sourceId: "comment-record",
            kind: "mention",
            createdAt,
            readAt: null,
          },
          {
            id: "revoked-delivery",
            source: "boards.comment_notification",
            sourceId: "revoked-record",
            kind: "reply",
            createdAt,
            readAt: null,
          },
        ],
        nextCursor: null,
        unread: 2,
      }),
    })
    .mockResolvedValueOnce({
      ok: true,
      json: async () => [
        {
          id: "comment-record",
          kind: "mention",
          createdAt,
          readAt: null,
          boardId: "board",
          threadId: "thread",
          board: { name: "Roadmap" },
        },
      ],
    });

  const result = await loadPage(
    new AbortController().signal,
    false,
    undefined,
    send,
  );

  expect(result.items).toHaveLength(1);
  expect(result.items[0]).toMatchObject({
    id: "delivery",
    readUrl: "/api/notifications/delivery/read",
    board: { name: "Roadmap" },
  });
  expect(noticeHref(result.items[0])).toBe("/boards/board#comment-thread");
  expect(send.mock.calls[1][0]).toBe(
    "/api/boards/notifications?ids=comment-record,revoked-record",
  );
});
