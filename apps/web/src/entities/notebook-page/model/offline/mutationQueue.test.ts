import { NotebookPageConflictError, NotebookPageRequestError } from "@/entities/notebook-page/model/api";

import { syncPageOperations } from "./mutationQueue";
import type { PageOperationStore, QueuedPageOperation } from "./mutationQueue";

const rename = (operationId: string, revision = 1): QueuedPageOperation => ({
  kind: "rename",
  notebookId: "notebook-1",
  pageId: "page-1",
  title: operationId,
  operationId,
  expectedRevision: revision,
});

const setup = (operations: QueuedPageOperation[]) => {
  let stored = operations;
  const store: PageOperationStore = {
    load: async () => stored,
    save: async (next) => {
      stored = next;
    },
  };
  const api = {
    create: jest.fn(),
    rename: jest.fn(),
    reorder: jest.fn(),
    getPages: jest.fn(),
  };
  return { store, api, stored: () => stored };
};

describe("syncPageOperations", () => {
  test("Повтор переноса после 409 не отправляет название страницы",async()=>{
    const {store,api}=setup([{kind:"rename",notebookId:"book",pageId:"page-1",parentId:null,expectedRevision:1,operationId:"move"}])
    api.rename.mockRejectedValueOnce(new NotebookPageConflictError({id:"page-1",revision:7,title:"Changed"} as never)).mockResolvedValue({id:"page-1",revision:8})
    await syncPageOperations({store,api})
    expect(api.rename.mock.calls[1][0].data).toStrictEqual({operationId:"move",parentId:null,expectedRevision:7})
  })
  test("Удалённый родитель не блокирует сохранение названия и следующие операции", async () => {
    const first = rename("move");
    if (first.kind !== "rename") throw new Error("Expected rename");
    const {store,api} = setup([{...first,parentId:"removed"},rename("next")]);
    api.rename.mockRejectedValueOnce(new NotebookPageRequestError(400)).mockResolvedValue({id:"page-1",revision:2});
    const result = await syncPageOperations({store,api});
    expect(api.rename).toHaveBeenCalledTimes(3);
    expect(api.rename.mock.calls[0][0].data.parentId).toBe("removed");
    expect(api.rename.mock.calls[1][0].data).toEqual({title:"move",expectedRevision:1,operationId:"move"});
    expect(result.synced).toBe(2);
  });

  test("Переносит подтверждённую ревизию в следующую операцию с постоянным operationId", async () => {
    const { store, api, stored } = setup([rename("first"), rename("second")]);
    api.rename.mockImplementation(async ({ pageId, data }) => ({
      id: pageId,
      revision: data.expectedRevision + 1,
    }));

    const result = await syncPageOperations({ store, api });

    expect(api.rename.mock.calls.map(([input]) => input.data.expectedRevision)).toEqual([1, 2]);
    expect(api.rename.mock.calls.map(([input]) => input.data.operationId)).toEqual(["first", "second"]);
    expect(result.remaining).toBe(0);
    expect(stored()).toEqual([]);
  });

  test("После 409 повторяет rename с той же операцией и свежей ревизией", async () => {
    const { store, api } = setup([rename("same")]);
    api.rename
      .mockRejectedValueOnce(new NotebookPageConflictError({ id: "page-1", revision: 7 } as never))
      .mockResolvedValue({ id: "page-1", revision: 8 });

    const result = await syncPageOperations({ store, api });

    expect(api.rename.mock.calls.map(([input]) => input.data)).toEqual([
      expect.objectContaining({ operationId: "same", expectedRevision: 1 }),
      expect.objectContaining({ operationId: "same", expectedRevision: 7 }),
    ]);
    expect(result.remaining).toBe(0);
  });

  test("Rebase reorder использует свежие ревизии, сохраняя локальный порядок", async () => {
    const operation: QueuedPageOperation = {
      kind: "reorder",
      notebookId: "notebook-1",
      operationId: "reorder-1",
      pages: [{ id: "page-1", position: 2, expectedRevision: 1 }],
    };
    const { store, api } = setup([operation]);
    api.reorder.mockRejectedValueOnce(new NotebookPageConflictError({ id: "page-1", revision: 4 } as never));
    api.getPages.mockResolvedValue([{ id: "page-1", revision: 4 }]);
    api.reorder.mockResolvedValue([{ id: "page-1", revision: 5 }]);

    await syncPageOperations({ store, api });

    expect(api.reorder).toHaveBeenLastCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          pages: [{ id: "page-1", position: 2, expectedRevision: 4 }],
        }),
      }),
    );
  });

  test("Удалённая страница становится recovery и остаётся в локальном журнале", async () => {
    const { store, api, stored } = setup([rename("deleted")]);
    api.rename.mockRejectedValue(new NotebookPageRequestError(404));

    const result = await syncPageOperations({ store, api });

    expect(result.recovery).toEqual([expect.objectContaining({ operationId: "deleted" })]);
    expect(stored()[0].recovery).toBe(true);
  });

  test("Сетевой сбой не подтверждает и не удаляет операцию", async () => {
    const { store, api, stored } = setup([rename("offline")]);
    api.rename.mockRejectedValue(new Error("network"));

    const result = await syncPageOperations({ store, api });

    expect(result.remaining).toBe(1);
    expect(stored()[0].operationId).toBe("offline");
  });
});
