import * as Y from "yjs";
import { PagesService } from "./pages.service";
import { PageSearchController } from "./page-search.controller";
import { NotebookPageRepository } from "./notebook-page.repository";

test("Корзина требует редактора и исключает незавершённые копии", async () => {
  const findMany = jest.fn().mockResolvedValue([]);
  const repo = new NotebookPageRepository({
    client: { notebookPage: { findMany } },
  } as never);
  const getOne = jest
    .fn()
    .mockResolvedValueOnce({ accessRole: "VIEWER" })
    .mockResolvedValue({ accessRole: "EDITOR" });
  const service = new PagesService(repo, { getOne } as never);
  await expect(service.deleted("book", "reader")).rejects.toMatchObject({
    status: 403,
  });
  expect(findMany).not.toHaveBeenCalled();
  await service.deleted("book", "editor");
  expect(findMany).toHaveBeenCalledWith(
    expect.objectContaining({
      where: { notebookId: "book", deletedAt: { gt: new Date(0) } },
    }),
  );
});

test.each([true, false])(
  "Восстановление добавляет страницу в конец с учётом доступности родителя (%s)",
  async (live) => {
    const current = { id: "page", notebookId: "book", parentId: "parent" };
    const updateMany = jest.fn().mockResolvedValue({ count: 1 });
    const findFirst = jest
      .fn()
      .mockResolvedValueOnce(live ? { id: "parent" } : null)
      .mockResolvedValueOnce({ position: 8 });
    const tx = {
      notebookPage: { findUnique: async () => current, findFirst, updateMany },
      notebookPageOperation: { findUnique: jest.fn(), create: jest.fn() },
      versionJob: { upsert: jest.fn() },
    };
    const repository = new NotebookPageRepository({
      client: { $transaction: (fn: (client: typeof tx) => unknown) => fn(tx) },
    } as never);
    await repository.setDeleted(
      "page",
      { operationId: "restore", expectedRevision: 3 },
      false,
    );
    expect(findFirst.mock.calls[0][0].where).toEqual({
      id: "parent",
      notebookId: "book",
      deletedAt: null,
    });
    expect(updateMany.mock.calls[0][0]).toMatchObject({
      where: { id: "page", revision: 3 },
      data: { position: 9, parentId: live ? "parent" : null, deletedAt: null },
    });
  },
);

test("Поиск выдаёт разные якоря и ограничивает каждую страницу 50 совпадениями", async () => {
  const doc = new Y.Doc();
  const text = new Y.XmlText();
  doc.getXmlFragment("content").push([text]);
  text.insert(0, "Test ".repeat(51));
  const api = new PageSearchController(
    { list: async () => [{ id: "a" }, { id: "b" }] } as never,
    { getState: async () => Y.encodeStateAsUpdate(doc) } as never,
  );
  const { items } = await api.find("book", { q: "test" });
  expect(items).toHaveLength(100);
  expect(new Set(items.slice(0, 50).map((i) => i.anchor)).size).toBe(50);
  expect(items[50].pageId).toBe("b");
  doc.destroy();
});
