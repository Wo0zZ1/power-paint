import { loadInbox, noticeHref } from "./inbox";

test("разные источники с одинаковым ID сохраняют свой адрес прочтения и хронологию", async () => {
  const send = jest.fn().mockImplementation(async (path: string) => ({
    ok: true,
    json: async () =>
      path.includes("notebook-pages")
        ? [
            {
              id: "id",
              createdAt: "2026-01-02T00:00:00.000Z",
              kind: "reply",
              threadId: "th",
              pageId: "p",
              page: { notebookId: "n", title: "Test" },
            },
          ]
        : path.includes("boards")
          ? [
              {
                id: "id",
                createdAt: "2026-01-01T00:00:00.000Z",
                kind: "welcome",
              },
            ]
          : [
              {
                id: "id",
                kind: "notebook_access",
                createdAt: "2026-01-03T00:00:00.000Z",
                target: null,
              },
            ],
  }));
  const { items, failed } = await loadInbox(new AbortController().signal, send);
  expect(failed).toBe(false);
  expect(items.map((i) => i.kind)).toEqual([
    "notebook_access",
    "reply",
    "welcome",
  ]);
  expect(new Set(items.map((i) => i.readUrl)).size).toBe(3);
  expect(noticeHref(items[0])).toBeUndefined();
  expect(noticeHref(items[1])).toBe("/notebooks/n?page=p#comment-th");
  expect(noticeHref(items[2])).toBe("/dashboard");
});

test("сбой одного сервиса не скрывает новые ответы и упоминания", async () => {
  const send = jest
    .fn()
    .mockResolvedValueOnce({
      ok: true,
      json: async () => [{ id: "c", kind: "mention" }],
    })
    .mockRejectedValueOnce(new Error("offline"))
    .mockResolvedValueOnce({ ok: false });
  const result = await loadInbox(new AbortController().signal, send);
  expect(result.failed).toBe(true);
  expect(result.items.map((item) => item.readUrl)).toEqual([
    "/api/notebook-pages/notifications/c/read",
  ]);
});
