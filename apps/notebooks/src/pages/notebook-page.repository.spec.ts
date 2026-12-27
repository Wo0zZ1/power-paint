import { NotebookPageRepository } from "./notebook-page.repository";

describe("NotebookPageRepository operation scope", () => {
  const operation = { findUnique: jest.fn() };
  const transaction = { notebookPageOperation: operation };
  const prisma = {
    client: {
      $transaction: (callback: (value: unknown) => unknown) =>
        callback(transaction),
    },
  };
  const repository = new NotebookPageRepository(prisma as never);

  beforeEach(() => jest.clearAllMocks());

  it("Не возвращает результат той же operationId из другой тетради", async () => {
    operation.findUnique.mockResolvedValue({
      notebookId: "other-notebook",
      pageId: "other-page",
      result: { id: "other-page" },
    });

    await expect(
      repository.createPage(
        "notebook-1",
        { title: "Local", operationId: "same" },
        "user-1",
      ),
    ).rejects.toMatchObject({ status: 409 });
  });

  it("Сохраняет idempotent retry в той же области и странице", async () => {
    operation.findUnique.mockResolvedValue({
      notebookId: "notebook-1",
      pageId: "page-1",
      result: { id: "page-1", title: "First" },
    });

    await expect(
      repository.renamePage("page-1", {
        title: "Ignored retry",
        operationId: "same",
        expectedRevision: 2,
      }),
    ).resolves.toEqual({ id: "page-1", title: "First" });
  });

  it("При одновременном повторе возвращает подтверждённый результат операции", async () => {
    const result = { id: "page-1", title: "First" };
    const saved = { notebookId: "notebook-1", pageId: "page-1", result };
    const concurrentRepository = new NotebookPageRepository({
      client: {
        $transaction: jest.fn().mockRejectedValueOnce({ code: "P2002" }),
        notebookPageOperation: {
          findUnique: jest.fn().mockResolvedValue(saved),
        },
      },
    } as never);

    await expect(
      concurrentRepository.createPage(
        "notebook-1",
        {
          title: "First",
          clientPageId: "page-1",
          operationId: "same",
        },
        "user-1",
      ),
    ).resolves.toEqual(result);
  });

  it("Отклоняет повтор operationId для другого действия на той же странице", async () => {
    operation.findUnique.mockResolvedValue({
      notebookId: "notebook-1",
      pageId: "page-1",
      result: { action: "delete", value: { id: "page-1" } },
    });

    await expect(
      repository.renamePage("page-1", {
        title: "Rename",
        expectedRevision: 2,
        operationId: "same",
      }),
    ).rejects.toMatchObject({ status: 409 });
  });
});
