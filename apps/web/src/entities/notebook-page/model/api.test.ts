import type {
  CreateNotebookPageData,
  NotebookPageMutation,
  ReorderNotebookPagesData,
  UpdateNotebookPageData,
} from "@power-paint/contracts";

import { NotebookPagesApi } from "./api";

const fetchMock = jest.fn();

const mutation: NotebookPageMutation = {
  expectedRevision: 1,
  operationId: "operation-1",
} as NotebookPageMutation;

beforeEach(() => {
  fetchMock.mockReset().mockResolvedValue({ ok: true, json: async () => ({}) });
  global.fetch = fetchMock;
});

const lastRequest = () => {
  const call = fetchMock.mock.calls.at(-1);
  return { url: call[0], init: call[1] };
};

test("Удалённые страницы запрашиваются отдельно без кеша", async () => {
  const previous = global.fetch;
  const load = jest.fn().mockResolvedValue({ ok: true, json: async () => [] });
  global.fetch = load;
  try {
    await NotebookPagesApi.deleted("book");
    expect(load).toHaveBeenCalledWith(
      "/api/notebooks/book/pages/deleted",
      expect.objectContaining({ cache: "no-store" }),
    );
  } finally {
    global.fetch = previous;
  }
});

describe("NotebookPagesApi", () => {
  test("Загружает плоский список страниц тетради", async () => {
    await NotebookPagesApi.getAll({ notebookId: "notebook-1" });

    expect(lastRequest().url).toBe("/api/notebooks/notebook-1/pages");
  });

  test("Загружает одну страницу с ролью доступа", async () => {
    await NotebookPagesApi.getOne({ pageId: "page-1" });

    expect(lastRequest().url).toBe("/api/notebook-pages/page-1");
  });

  test("Создаёт страницу JSON-запросом", async () => {
    const data = {
      title: "",
      operationId: "operation-1",
    } as CreateNotebookPageData;
    await NotebookPagesApi.createOne({ notebookId: "notebook-1", data });

    const { url, init } = lastRequest();
    expect(url).toBe("/api/notebooks/notebook-1/pages");
    expect(init.method).toBe("POST");
    expect(new Headers(init.headers).get("Content-Type")).toBe(
      "application/json",
    );
    expect(JSON.parse(init.body)).toEqual(data);
  });

  test("Переименовывает страницу с проверкой ревизии", async () => {
    const data = { title: "Page", ...mutation } as UpdateNotebookPageData;
    await NotebookPagesApi.updateOne({ pageId: "page-1", data });

    const { url, init } = lastRequest();
    expect(url).toBe("/api/notebook-pages/page-1");
    expect(init.method).toBe("PATCH");
    expect(JSON.parse(init.body)).toEqual(data);
  });

  test("Удаляет страницу с телом операции", async () => {
    await NotebookPagesApi.removeOne({ pageId: "page-1", data: mutation });

    const { url, init } = lastRequest();
    expect(url).toBe("/api/notebook-pages/page-1");
    expect(init.method).toBe("DELETE");
    expect(JSON.parse(init.body)).toEqual(mutation);
  });

  test("Восстанавливает страницу", async () => {
    await NotebookPagesApi.restoreOne({ pageId: "page-1", data: mutation });

    const { url, init } = lastRequest();
    expect(url).toBe("/api/notebook-pages/page-1/restore");
    expect(init.method).toBe("POST");
    expect(JSON.parse(init.body)).toEqual(mutation);
  });

  test("Меняет порядок страниц внутри тетради", async () => {
    const data = {
      operationId: "operation-1",
      pages: [{ id: "page-1", position: 2, expectedRevision: 1 }],
    } as ReorderNotebookPagesData;
    await NotebookPagesApi.reorder({ notebookId: "notebook-1", data });

    const { url, init } = lastRequest();
    expect(url).toBe("/api/notebooks/notebook-1/pages/reorder");
    expect(init.method).toBe("POST");
    expect(JSON.parse(init.body)).toEqual(data);
  });

  test("Сохраняет metadata приватного вложения", async () => {
    const data = {
      providerFileKey: "file-key",
      name: "document.pdf",
      mimeType: "application/pdf",
      size: 1024,
      receipt: "a".repeat(64),
    };
    await NotebookPagesApi.createAttachment({ pageId: "page-1", data });

    const { url, init } = lastRequest();
    expect(url).toBe("/api/notebook-pages/page-1/attachments");
    expect(init.method).toBe("POST");
    expect(JSON.parse(init.body)).toEqual(data);
  });

  test("Запрашивает signed URL внутри страницы", async () => {
    await NotebookPagesApi.getAttachmentUrl({
      pageId: "page-1",
      attachmentId: "attachment-1",
    });

    expect(lastRequest().url).toBe(
      "/api/notebook-pages/page-1/attachments/attachment-1/url",
    );
  });

  test("Загружает и создаёт версии страницы", async () => {
    await NotebookPagesApi.getVersions({ pageId: "page-1" });
    expect(lastRequest().url).toBe("/api/notebook-pages/page-1/versions");

    await NotebookPagesApi.createVersion({
      pageId: "page-1",
      data: { name: "Checkpoint" },
    });
    expect(lastRequest()).toMatchObject({
      url: "/api/notebook-pages/page-1/versions",
      init: { method: "POST" },
    });
  });

  test("Загружает preview и восстанавливает версию с ревизией", async () => {
    await NotebookPagesApi.getVersionPreview({
      pageId: "page-1",
      versionId: "v1",
    });
    expect(lastRequest().url).toBe("/api/notebook-pages/page-1/versions/v1");

    await NotebookPagesApi.restoreVersion({
      pageId: "page-1",
      versionId: "v1",
      data: { expectedRevision: 3 },
    });
    expect(lastRequest()).toMatchObject({
      url: "/api/notebook-pages/page-1/versions/v1/restore",
      init: { method: "POST" },
    });
  });

  test("Отправляет recovery copy с base64 содержимым", async () => {
    await NotebookPagesApi.recoverCopy({
      pageId: "deleted-page",
      data: {
        clientPageId: "new-page",
        operationId: "operation-1",
        title: "Recovered",
        state: "AAA=",
      },
    });

    expect(lastRequest()).toMatchObject({
      url: "/api/notebook-pages/deleted-page/recovery-copy",
      init: { method: "POST" },
    });
  });

  test("Сохраняет актуальную страницу из ответа 409", async () => {
    fetchMock.mockResolvedValue({
      ok: false,
      status: 409,
      json: async () => ({
        code: "REVISION_CONFLICT",
        page: { id: "page-1", revision: 7 },
      }),
    });

    await expect(
      NotebookPagesApi.restoreVersion({
        pageId: "page-1",
        versionId: "v1",
        data: { expectedRevision: 3 },
      }),
    ).rejects.toMatchObject({
      status: 409,
      code: "REVISION_CONFLICT",
      page: { id: "page-1", revision: 7 },
    });
  });
});
