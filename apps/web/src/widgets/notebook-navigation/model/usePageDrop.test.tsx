import type { NotebookPage } from "@power-paint/contracts";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook } from "@testing-library/react";
import type { ReactNode } from "react";

import { notebookPagesKeys } from "@/entities/notebook-page/model/queryKeys";

import { usePageDrop } from "./usePageDrop";

const mockUpdateOne = jest.fn();
const mockReorder = jest.fn();
const mockGetAll = jest.fn();
jest.mock("@/entities/notebook-page/model/api", () => ({
  NotebookPagesApi: {
    updateOne: (...args: unknown[]) => mockUpdateOne(...args),
    reorder: (...args: unknown[]) => mockReorder(...args),
    getAll: (...args: unknown[]) => mockGetAll(...args),
  },
}));

const mockRenameOffline = jest.fn();
const mockReorderOffline = jest.fn();
jest.mock("@/entities/notebook-page/model/offline/offlineActions", () => ({
  renameOfflineNotebookPage: (...args: unknown[]) => mockRenameOffline(...args),
  reorderOfflineNotebookPages: (...args: unknown[]) =>
    mockReorderOffline(...args),
}));

const makePage = (
  id: string,
  position: number,
  parentId: string | null = null,
): NotebookPage =>
  ({
    id,
    title: `Page ${id}`,
    position,
    parentId,
    notebookId: "nb-1",
    revision: 3,
  }) as NotebookPage;

const pages = [
  makePage("A", 1),
  makePage("A1", 2, "A"),
  makePage("B", 3),
  makePage("B1", 4, "B"),
];

function setup(queryClient: QueryClient) {
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
  return renderHook(() => usePageDrop({ pages, actorId: "user-1" }), {
    wrapper,
  });
}

describe("usePageDrop", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    Object.defineProperty(navigator, "onLine", {
      value: true,
      configurable: true,
    });
    mockGetAll.mockResolvedValue(pages);
  });

  afterEach(() => {
    Object.defineProperty(navigator, "onLine", {
      value: true,
      configurable: true,
    });
  });

  it("при сортировке внутри родителя вызывает только reorder с позициями и ревизиями", async () => {
    mockReorder.mockResolvedValue(pages);
    const client = new QueryClient();
    const { result } = setup(client);

    await act(async () => {
      await result.current.dropPage("B", {
        targetId: "A",
        placement: "before",
      });
    });

    expect(mockUpdateOne).not.toHaveBeenCalled();
    expect(mockReorder).toHaveBeenCalledTimes(1);
    const call = mockReorder.mock.calls[0][0];
    expect(call.notebookId).toBe("nb-1");
    expect(call.data.pages).toHaveLength(4);
    expect(
      call.data.pages.map((p: { position: number }) => p.position),
    ).toEqual([1, 2, 3, 4]);
  });

  it("при смене родителя с перестановкой вызывает updateOne затем reorder с новой ревизией перенесённой страницы", async () => {
    const updated = { ...pages[2], parentId: "A", revision: 4 };
    mockUpdateOne.mockResolvedValue(updated);
    mockReorder.mockResolvedValue([]);
    const client = new QueryClient();
    const { result } = setup(client);

    let ok = false;
    await act(async () => {
      ok = await result.current.dropPage("B", {
        targetId: "A1",
        placement: "before",
      });
    });

    expect(ok).toBe(true);
    expect(mockUpdateOne).toHaveBeenCalledTimes(1);
    expect(mockUpdateOne.mock.calls[0][0]).toEqual({
      pageId: "B",
      data: expect.objectContaining({
        parentId: "A",
        expectedRevision: 3,
        operationId: expect.any(String),
      }),
    });
    expect(mockUpdateOne.mock.calls[0][0].data).not.toHaveProperty("title");
    expect(mockReorder).toHaveBeenCalledTimes(1);
    const reorderPages = mockReorder.mock.calls[0][0].data.pages;
    const moved = reorderPages.find((p: { id: string }) => p.id === "B");
    expect(moved.expectedRevision).toBe(4);
    for (const item of reorderPages) {
      if (item.id !== "B") expect(item.expectedRevision).toBe(3);
    }
    expect(mockUpdateOne.mock.invocationCallOrder[0]).toBeLessThan(
      mockReorder.mock.invocationCallOrder[0],
    );
  });

  it("при смене только parentId без смены порядка соседей не вызывает reorder", async () => {
    mockUpdateOne.mockResolvedValue({
      ...pages[2],
      parentId: "A",
      revision: 4,
    });
    const client = new QueryClient();
    const { result } = setup(client);

    await act(async () => {
      await result.current.dropPage("B", {
        targetId: "A",
        placement: "inside",
      });
    });

    expect(mockUpdateOne).toHaveBeenCalledTimes(1);
    expect(mockReorder).not.toHaveBeenCalled();
  });

  it("для no-op не вызывает сеть и завершается успехом", async () => {
    const client = new QueryClient();
    const { result } = setup(client);

    let ok = false;
    await act(async () => {
      ok = await result.current.dropPage("A1", {
        targetId: "A1",
        placement: "inside",
      });
    });
    expect(ok).toBe(true);
    expect(mockUpdateOne).not.toHaveBeenCalled();
    expect(mockReorder).not.toHaveBeenCalled();
  });

  it("при 409 в reorder после успешного updateOne ставит error и перезапрашивает список", async () => {
    const errorSpy = jest.spyOn(console, "error").mockImplementation(() => {});
    const updated = { ...pages[2], parentId: "A", revision: 4 };
    mockUpdateOne.mockResolvedValue(updated);
    mockReorder.mockRejectedValue(new Error("REVISION_CONFLICT"));
    const client = new QueryClient();
    client.setQueryData(
      notebookPagesKeys.list({ notebookId: "nb-1", actorId: "user-1" }),
      pages,
    );
    const invalidateSpy = jest.spyOn(client, "invalidateQueries");
    const { result } = setup(client);

    let ok = true;
    await act(async () => {
      ok = await result.current.dropPage("B", {
        targetId: "A1",
        placement: "before",
      });
    });

    expect(ok).toBe(false);
    expect(result.current.error).toBe(true);
    expect(result.current.busy).toBe(false);
    expect(invalidateSpy).toHaveBeenCalledWith(
      expect.objectContaining({ queryKey: notebookPagesKeys.all }),
    );
    errorSpy.mockRestore();
  });

  it("офлайн ставит rename с parentId и reorder в очередь без сетевых вызовов", async () => {
    Object.defineProperty(navigator, "onLine", {
      value: false,
      configurable: true,
    });
    mockRenameOffline.mockResolvedValue(undefined);
    mockReorderOffline.mockResolvedValue(undefined);
    const client = new QueryClient();
    const { result } = setup(client);

    await act(async () => {
      await result.current.dropPage("B", {
        targetId: "A1",
        placement: "before",
      });
    });

    expect(mockUpdateOne).not.toHaveBeenCalled();
    expect(mockReorder).not.toHaveBeenCalled();
    expect(mockRenameOffline).toHaveBeenCalledWith(
      expect.objectContaining({ parentId: "A", actorId: "user-1" }),
    );
    expect(mockReorderOffline).toHaveBeenCalledWith(
      expect.objectContaining({ notebookId: "nb-1", actorId: "user-1" }),
    );
  });
});
