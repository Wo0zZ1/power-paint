jest.mock("@tanstack/react-query", () => ({
  ...jest.requireActual("@tanstack/react-query"),
  useQueryClient: jest.fn(),
}));

jest.mock("next/navigation", () => ({
  useRouter: jest.fn(),
  useSearchParams: jest.fn(),
}));

jest.mock("@/entities/notebook-page/model/queries", () => ({
  ...jest.requireActual("@/entities/notebook-page/model/queries"),
  useNotebookPagesQuery: jest.fn(),
}));

jest.mock("@/entities/notebook-page/model/mutations", () => ({
  useCreateNotebookPageMutation: jest.fn(),
}));

jest.mock("@/entities/notebook-page/model/offline/metadataStore", () => ({
  NOTEBOOK_METADATA_CHANGED: "test-metadata",
  pageScopeKey: ({
    actorId,
    notebookId,
  }: {
    actorId: string | null;
    notebookId: string;
  }) => JSON.stringify([actorId, notebookId]),
  recordServerPages: jest.fn().mockResolvedValue(undefined),
  readPageSnapshot: jest.fn(),
  updatePageSnapshot: jest.fn().mockResolvedValue(undefined),
}));

jest.mock("@/entities/notebook-page/model/offline/offlinePages", () => ({
  ...jest.requireActual("@/entities/notebook-page/model/offline/offlinePages"),
  createOfflineNotebookPage: jest.fn(),
  syncNotebookPageOperations: jest.fn(),
}));

import type { NotebookPage } from "@power-paint/contracts";
import {
  QueryClient,
  QueryClientProvider,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import { useRouter, useSearchParams } from "next/navigation";
import type { ReactNode } from "react";

import {
  NotebookPageRequestError,
  NotebookPagesApi,
} from "@/entities/notebook-page/model/api";
import { useCreateNotebookPageMutation } from "@/entities/notebook-page/model/mutations";
import { readPageSnapshot } from "@/entities/notebook-page/model/offline/metadataStore";
import {
  createOfflineNotebookPage,
  syncNotebookPageOperations,
} from "@/entities/notebook-page/model/offline/offlinePages";
import { useNotebookPagesQuery } from "@/entities/notebook-page/model/queries";
import { notebookPagesKeys } from "@/entities/notebook-page/model/queryKeys";

import { useNotebookPages } from "./useNotebookPages";

const pages = [
  { id: "page-1", title: "First", position: 1 },
  { id: "page-2", title: "Second", position: 2 },
] as NotebookPage[];

const localCreateResult = (page: NotebookPage) => ({
  page,
  snapshot: {
    pages,
    missingPages: [],
    operations: [
      {
        kind: "create",
        notebookId: "notebook-1",
        pageId: page.id,
        title: "",
        operationId: "create-local",
        localPage: page,
      },
    ],
  },
});

describe("useNotebookPages", () => {
  const push = jest.fn();
  const replace = jest.fn();
  const mutateAsync = jest.fn();
  let queryClient: QueryClient;

  beforeEach(() => {
    jest.clearAllMocks();
    queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    (useQueryClient as jest.Mock).mockReturnValue(queryClient);
    (useRouter as jest.Mock).mockReturnValue({ push, replace });
    (useSearchParams as jest.Mock).mockReturnValue({ get: () => null });
    (useNotebookPagesQuery as jest.Mock).mockReturnValue({
      data: pages,
      isPending: false,
      isError: false,
      refetch: jest.fn(),
    });
    (useCreateNotebookPageMutation as jest.Mock).mockReturnValue({
      mutateAsync,
      isPending: false,
    });
    (readPageSnapshot as jest.Mock).mockResolvedValue({
      operations: [],
      missingPages: [],
    });
    (syncNotebookPageOperations as jest.Mock).mockResolvedValue({
      remaining: 0,
      recovery: [],
    });
  });

  afterEach(() => {
    queryClient.clear();
    jest.restoreAllMocks();
  });

  test("Выбирает первую страницу и отражает её в URL", async () => {
    const { result } = renderHook(() => useNotebookPages("notebook-1"));
    await act(async () => {});

    expect(result.current.currentPage).toEqual(pages[0]);
    expect(replace).toHaveBeenCalledWith("/notebooks/notebook-1?page=page-1");
  });

  test("Переключает страницу через URL", async () => {
    const { result } = renderHook(() => useNotebookPages("notebook-1"));
    await act(async () => {});

    act(() => result.current.selectPage(pages[1]));

    expect(push).toHaveBeenCalledWith("/notebooks/notebook-1?page=page-2");
  });

  test("При сетевой перезагрузке ждёт локальную страницу из URL до подстановки первой", async () => {
    const pending = {
      id: "pending-page",
      title: "Draft",
      position: 3,
    } as NotebookPage;
    (useSearchParams as jest.Mock).mockReturnValue({ get: () => pending.id });
    let deliver!: (snapshot: object) => void;
    (readPageSnapshot as jest.Mock).mockReturnValue(
      new Promise<object>((resolve) => {
        deliver = resolve;
      }),
    );
    const { result } = renderHook(() =>
      useNotebookPages("notebook-1", "alice"),
    );

    expect(replace).not.toHaveBeenCalled();
    expect(result.current.isPending).toBe(true);
    await act(async () =>
      deliver({
        missingPages: [],
        operations: [
          {
            kind: "create",
            notebookId: "notebook-1",
            operationId: "create-pending",
            title: "Draft",
            pageId: pending.id,
            localPage: pending,
          },
        ],
      }),
    );

    expect(result.current.currentPage?.id).toBe(pending.id);
    expect(result.current.isCurrentPageAcknowledged).toBe(false);
    expect(replace).not.toHaveBeenCalled();
  });

  test("Сохраняет подтверждённую страницу при сетевой ошибке свежего GET без кэша", async () => {
    const saved = {
      id: "saved-page",
      title: "Draft",
      position: 3,
    } as NotebookPage;
    (useSearchParams as jest.Mock).mockReturnValue({ get: () => saved.id });
    (readPageSnapshot as jest.Mock).mockResolvedValue({
      pages: [...pages, saved],
      missingPages: [],
      operations: [],
    });
    (useNotebookPagesQuery as jest.Mock).mockReturnValue({
      data: undefined,
      error: new TypeError("Network unavailable"),
      isPending: false,
      isRefetchError: false,
      isError: true,
      refetch: jest.fn(),
    });
    const { result } = renderHook(() =>
      useNotebookPages("notebook-1", "alice"),
    );

    await waitFor(() => expect(result.current.currentPage?.id).toBe(saved.id));
    expect(result.current.isError).toBe(false);
    expect(result.current.isCurrentPageAcknowledged).toBe(true);
    expect(replace).not.toHaveBeenCalled();
  });

  test("Не открывает локальный список при ошибке доступа к свежему GET", async () => {
    const saved = {
      id: "saved-page",
      title: "Draft",
      position: 3,
    } as NotebookPage;
    (useSearchParams as jest.Mock).mockReturnValue({ get: () => saved.id });
    (readPageSnapshot as jest.Mock).mockResolvedValue({
      pages: [...pages, saved],
      missingPages: [],
      operations: [],
    });
    (useNotebookPagesQuery as jest.Mock).mockReturnValue({
      data: undefined,
      error: new NotebookPageRequestError(403),
      isPending: false,
      isRefetchError: false,
      isError: true,
      refetch: jest.fn(),
    });
    const { result } = renderHook(() =>
      useNotebookPages("notebook-1", "alice"),
    );

    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(result.current.currentPage).toBeUndefined();
    expect(replace).not.toHaveBeenCalled();
  });

  test("При ошибке сети использует cached shell страниц", async () => {
    const cached = [{ id: "cached", title: "Cached" }] as NotebookPage[];
    (useNotebookPagesQuery as jest.Mock).mockReturnValue({
      data: undefined,
      isPending: false,
      isError: true,
      refetch: jest.fn(),
    });
    jest.spyOn(navigator, "onLine", "get").mockReturnValue(false);
    (readPageSnapshot as jest.Mock).mockResolvedValue({
      pages: cached,
      operations: [],
      missingPages: [],
    });
    const { result } = renderHook(() => useNotebookPages("notebook-1"));

    await waitFor(() => expect(result.current.currentPage).toEqual(cached[0]));
  });

  test("Создаёт локальную страницу офлайн без сетевой mutation", async () => {
    jest.spyOn(navigator, "onLine", "get").mockReturnValue(false);
    const page = { id: "offline-page", title: "" } as NotebookPage;
    const pushState = jest.spyOn(window.history, "pushState");
    (createOfflineNotebookPage as jest.Mock).mockResolvedValue(
      localCreateResult(page),
    );
    const { result } = renderHook(() =>
      useNotebookPages("notebook-1", "alice"),
    );
    await act(async () => {});

    await act(() => result.current.createPage());

    expect(createOfflineNotebookPage).toHaveBeenCalledWith(
      expect.objectContaining({ notebookId: "notebook-1", position: 3 }),
    );
    expect(mutateAsync).not.toHaveBeenCalled();
    expect(pushState).toHaveBeenCalledWith(
      null,
      "",
      "/notebooks/notebook-1?page=offline-page",
    );
  });

  test("Отключает локальные страницы предыдущего аккаунта при смене пользователя", async () => {
    jest.spyOn(navigator, "onLine", "get").mockReturnValue(false);
    const cached = [{ id: "private-page", title: "Cached" }] as NotebookPage[];
    (useNotebookPagesQuery as jest.Mock).mockReturnValue({
      isPending: true,
      refetch: jest.fn(),
    });
    (readPageSnapshot as jest.Mock).mockImplementation(
      async ({ actorId }: { actorId: string }) => ({
        pages: actorId === "alice" ? cached : undefined,
        operations: [],
        missingPages: [],
      }),
    );
    const { result, rerender } = renderHook(
      ({ actorId }) => useNotebookPages("notebook-1", actorId),
      { initialProps: { actorId: "alice" } },
    );
    await waitFor(() => expect(result.current.currentPage).toEqual(cached[0]));

    rerender({ actorId: "bob" });

    expect(result.current.currentPage).toBeUndefined();
    await waitFor(() => expect(result.current.isError).toBe(true));
  });

  test("После потери ответа сервера сохраняет исходные идентификаторы создания страницы", async () => {
    mutateAsync.mockRejectedValueOnce(new TypeError("Failed to fetch"));
    (createOfflineNotebookPage as jest.Mock).mockResolvedValue(
      localCreateResult({ id: "local" } as NotebookPage),
    );
    const { result } = renderHook(() =>
      useNotebookPages("notebook-1", "alice"),
    );
    await act(async () => {});
    await act(() => result.current.createPage());
    const { clientPageId, operationId } = mutateAsync.mock.lastCall[0].data;
    expect(createOfflineNotebookPage).toHaveBeenCalledWith(
      expect.objectContaining({
        createdBy: "alice",
        pageId: clientPageId,
        operationId,
      }),
    );
  });

  test("Открывает офлайн-страницу до завершения повторного чтения IndexedDB", async () => {
    jest.spyOn(navigator, "onLine", "get").mockReturnValue(false);
    const pending = {
      id: "offline-page",
      title: "",
      position: 3,
    } as NotebookPage;
    let requested = pages[0].id;
    (useSearchParams as jest.Mock).mockReturnValue({ get: () => requested });
    (readPageSnapshot as jest.Mock).mockResolvedValue({
      pages,
      operations: [],
      missingPages: [],
    });
    const replaceState = jest.spyOn(window.history, "replaceState");
    const { result, rerender } = renderHook(() =>
      useNotebookPages("notebook-1", "alice"),
    );
    await act(async () => {});
    const oldRead = Promise.withResolvers<object>();
    (readPageSnapshot as jest.Mock).mockReturnValue(oldRead.promise);
    (createOfflineNotebookPage as jest.Mock).mockImplementation(async () => {
      window.dispatchEvent(
        new CustomEvent("test-metadata", {
          detail: JSON.stringify(["alice", "notebook-1"]),
        }),
      );
      return localCreateResult(pending);
    });

    await act(() => result.current.createPage());
    requested = pending.id;
    rerender();

    expect(result.current.currentPage?.id).toBe(pending.id);
    expect(result.current.isCurrentPageAcknowledged).toBe(false);
    expect(replaceState).not.toHaveBeenCalled();

    await act(async () =>
      oldRead.resolve({ pages, operations: [], missingPages: [] }),
    );

    expect(result.current.currentPage?.id).toBe(pending.id);
    expect(replaceState).not.toHaveBeenCalled();
  });

  test("Возобновляет отправку после сетевого сбоя без нового события online", async () => {
    mutateAsync.mockRejectedValueOnce(new TypeError("Failed to fetch"));
    (createOfflineNotebookPage as jest.Mock).mockResolvedValue(
      localCreateResult({ id: "local" } as NotebookPage),
    );
    const { result } = renderHook(() =>
      useNotebookPages("notebook-1", "alice", undefined, true),
    );
    await act(async () => {});
    expect(syncNotebookPageOperations).toHaveBeenCalledTimes(1);

    await act(() => result.current.createPage());

    expect(syncNotebookPageOperations).toHaveBeenCalledTimes(2);
  });

  test("Создаёт безымянную страницу и открывает её", async () => {
    const page = { id: "page-3", title: "" } as NotebookPage;
    mutateAsync.mockResolvedValue(page);
    const { result } = renderHook(() =>
      useNotebookPages("notebook-1", "alice"),
    );
    await act(async () => {});

    await act(() => result.current.createPage());

    expect(mutateAsync).toHaveBeenCalledWith({
      notebookId: "notebook-1",
      data: {
        title: "",
        clientPageId: expect.any(String),
        operationId: expect.any(String),
      },
    });
    expect(push).toHaveBeenCalledWith("/notebooks/notebook-1?page=page-3");
  });

  test("Сохраняет новую страницу выбранной между ack и обновлением списка", async () => {
    const pending = {
      id: "pending-page",
      title: "",
      position: 3,
    } as NotebookPage;
    let serverPages = pages;
    let finishSync:
      ((value: { synced: number; remaining: number }) => void) | undefined;
    const refetch = jest.fn().mockImplementation(async () => {
      serverPages = [pending];
    });
    (useSearchParams as jest.Mock).mockReturnValue({
      get: () => pending.id,
    });
    (useNotebookPagesQuery as jest.Mock).mockImplementation(() => ({
      data: serverPages,
      isPending: false,
      isError: false,
      refetch,
    }));
    (readPageSnapshot as jest.Mock).mockResolvedValue({
      pages: [pending],
      operations: [
        {
          kind: "create",
          notebookId: "notebook-1",
          pageId: pending.id,
          title: "",
          operationId: "create-pending",
          localPage: pending,
        },
      ],
      missingPages: [],
    });
    (syncNotebookPageOperations as jest.Mock).mockReturnValue(
      new Promise((resolve) => {
        finishSync = resolve;
      }),
    );
    const { result } = renderHook(() =>
      useNotebookPages("notebook-1", "alice", undefined, true),
    );
    await waitFor(() =>
      expect(result.current.currentPage?.id).toBe(pending.id),
    );
    expect(syncNotebookPageOperations).toHaveBeenCalledTimes(1);

    (readPageSnapshot as jest.Mock).mockResolvedValue({
      pages: [pending],
      operations: [],
      missingPages: [],
    });
    await act(async () => {
      window.dispatchEvent(
        new CustomEvent("test-metadata", {
          detail: JSON.stringify(["alice", "notebook-1"]),
        }),
      );
    });

    expect(result.current.currentPage?.id).toBe(pending.id);
    await act(async () => finishSync?.({ synced: 1, remaining: 0 }));
    await waitFor(() =>
      expect(result.current).toMatchObject({ isCurrentPageAcknowledged: true }),
    );
    expect(result.current.currentPage?.id).toBe(pending.id);
    expect(refetch).toHaveBeenCalledTimes(1);
  });

  test("После ack получает свежий список и не подменяет созданную страницу ответом старого GET", async () => {
    const pending = {
      id: "pending-page",
      title: "Draft",
      position: 3,
    } as NotebookPage;
    let deliverStalePages!: (value: NotebookPage[]) => void;
    const stalePages = new Promise<NotebookPage[]>((resolve) => {
      deliverStalePages = resolve;
    });
    const getAll = jest
      .spyOn(NotebookPagesApi, "getAll")
      .mockReturnValueOnce(stalePages)
      .mockResolvedValue([...pages, pending]);
    (useNotebookPagesQuery as jest.Mock).mockImplementation(
      (notebookId: string, actorId: string | null) =>
        useQuery({
          queryKey: notebookPagesKeys.list({ notebookId, actorId }),
          queryFn: () => NotebookPagesApi.getAll({ notebookId }),
        }),
    );
    (useSearchParams as jest.Mock).mockReturnValue({
      get: () => pending.id,
    });
    let snapshot = {
      pages: [pending],
      operations: [
        {
          kind: "create",
          notebookId: "notebook-1",
          operationId: "create-pending",
          title: "Draft",
          pageId: pending.id,
          localPage: pending,
        },
      ],
      missingPages: [],
    };
    (readPageSnapshot as jest.Mock).mockImplementation(async () => snapshot);
    let finishSync!: (value: {
      synced: number;
      remaining: number;
      recovery: [];
    }) => void;
    (syncNotebookPageOperations as jest.Mock).mockReturnValue(
      new Promise((resolve) => {
        finishSync = resolve;
      }),
    );
    const wrapper = ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    );
    const { result } = renderHook(
      () => useNotebookPages("notebook-1", "alice", undefined, true),
      { wrapper },
    );
    await waitFor(() =>
      expect(result.current.currentPage?.id).toBe(pending.id),
    );
    await waitFor(() => expect(getAll).toHaveBeenCalledTimes(1));

    snapshot = {
      pages: [...pages, pending],
      operations: [],
      missingPages: [],
    };
    await act(async () =>
      finishSync({ synced: 1, remaining: 0, recovery: [] }),
    );
    await act(async () => {
      deliverStalePages(pages);
      await stalePages;
    });

    await waitFor(() =>
      expect(result.current.isCurrentPageAcknowledged).toBe(true),
    );
    expect(result.current.currentPage?.id).toBe(pending.id);
    expect(replace).not.toHaveBeenCalled();
    expect(getAll).toHaveBeenCalledTimes(2);
  });

  test("Запрещает подключение только неподтверждённой новой страницы", async () => {
    const pending = {
      id: "pending-page",
      title: "",
      position: 1,
    } as NotebookPage;
    (useSearchParams as jest.Mock).mockReturnValue({
      get: () => pending.id,
    });
    (readPageSnapshot as jest.Mock).mockResolvedValue({
      pages: [pending],
      operations: [
        {
          kind: "create",
          notebookId: "notebook-1",
          pageId: pending.id,
          title: "",
          operationId: "create-pending",
          localPage: pending,
        },
        {
          kind: "rename",
          notebookId: "notebook-1",
          pageId: "page-1",
          title: "Renamed",
          operationId: "rename-existing",
          expectedRevision: 1,
        },
      ],
      missingPages: [],
    });
    const { result } = renderHook(() =>
      useNotebookPages("notebook-1", "alice"),
    );

    await waitFor(() =>
      expect(result.current.currentPage?.id).toBe(pending.id),
    );
    expect(result.current).toMatchObject({ isCurrentPageAcknowledged: false });
  });
});
