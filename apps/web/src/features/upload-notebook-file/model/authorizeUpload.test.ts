import { authorizeNotebookUpload } from "./authorizeUpload";

const fetchMock = jest.fn();

beforeEach(() => {
  fetchMock.mockReset();
  global.fetch = fetchMock;
});

describe("authorizeNotebookUpload", () => {
  test("Отклоняет анонимную загрузку до запроса файла", async () => {
    await expect(
      authorizeNotebookUpload({ userId: null, pageId: "page-1" }),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  test("Отклоняет viewer по фактической роли страницы", async () => {
    fetchMock.mockResolvedValue({
      ok: true,
      json: async () => ({ accessRole: "VIEWER" }),
    });

    await expect(
      authorizeNotebookUpload({ userId: "user-1", pageId: "page-1" }),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
  });

  test("Возвращает metadata editor и сохраняет cookies запроса", async () => {
    fetchMock.mockResolvedValue({
      ok: true,
      json: async () => ({ page: { id: "page-1" }, accessRole: "EDITOR" }),
    });

    await expect(
      authorizeNotebookUpload({
        userId: "user-1",
        pageId: "page-1",
        cookieString: "session=test",
      }),
    ).resolves.toEqual({ userId: "user-1", pageId: "page-1" });
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/notebook-pages/page-1",
      expect.objectContaining({
        headers: { Cookie: "session=test" },
      }),
    );
  });
});
