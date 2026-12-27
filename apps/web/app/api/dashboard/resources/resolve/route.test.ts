/** @jest-environment node */
import { GET } from "./route";

const id = crypto.randomUUID();
const page = crypto.randomUUID();
const resolve = (href: string) =>
  GET(
    new Request(
      "http://localhost/api/dashboard/resources/resolve?href=" +
        encodeURIComponent(href),
      { headers: { cookie: "session=test" } },
    ),
  );

const request = jest.spyOn(global, "fetch");
beforeEach(() => {
  process.env.GATEWAY_URL = "http://gateway";
  request.mockReset().mockRejectedValue(new Error("Unexpected request"));
});
afterAll(() => request.mockRestore());

test.each(["boards", "notebooks"])(
  "Открывает %s с правами читателя без раскрытия участников",
  async (kind) => {
    request.mockResolvedValueOnce(
      Response.json({
        accessRole: "VIEWER",
        [kind.slice(0, -1)]: { id, name: "Shared", members: ["private"] },
      }),
    );
    const href = `/${kind}/${id}`;
    const result = await resolve(href);
    expect(request).toHaveBeenCalledWith(
      "http://gateway/api" + href,
      expect.objectContaining({
        headers: { Cookie: "session=test" },
        cache: "no-store",
      }),
    );
    expect(result.headers.get("cache-control")).toBe("private, no-store");
    expect(await result.json()).toEqual({ href, name: "Shared" });
  },
);

test("Проверяет соответствие страницы тетради", async () => {
  const href = `/notebooks/${id}?page=${page}`;
  for (const notebookId of [id, crypto.randomUUID()]) {
    request.mockResolvedValueOnce(
      Response.json({
        accessRole: "VIEWER",
        page: { id: page, notebookId, title: "Page" },
      }),
    );
    const response = await resolve(href);
    if (notebookId === id)
      expect(await response.json()).toEqual({ href, name: "Page" });
    else expect(response.status).toBe(404);
  }
});

test.each([401, 403, 404])(
  "Скрывает метаданные недоступной ссылки при %i",
  async (status) => {
    request.mockResolvedValueOnce(
      Response.json({ name: "Secret" }, { status }),
    );
    const response = await resolve(`/boards/${id}`);
    expect(response.status).toBe(404);
    expect(await response.json()).toBeNull();
  },
);

test("После отзыва доступа скрывает прежнее название даже при ответе 200 с NONE", async () => {
  const board = { id, name: "Secret" };
  const href = `/boards/${id}`;
  request
    .mockResolvedValueOnce(Response.json({ board, accessRole: "VIEWER" }))
    .mockResolvedValueOnce(Response.json({ board, accessRole: "NONE" }));
  expect((await resolve(href)).status).toBe(200);
  const revoked = await resolve(href);
  expect(revoked.status).toBe(404);
  expect(await revoked.json()).toBeNull();
  expect(request).toHaveBeenCalledTimes(2);
});

test("При сетевой ошибке возвращает 502 без подробностей", async () => {
  const response = await resolve(`/boards/${id}`);
  expect(response.status).toBe(502);
  expect(await response.json()).toBeNull();
});

test.each([
  "//evil.test",
  "/boards/x",
  `/boards/${id}?page=${page}`,
  `/notebooks/${id}/../${id}`,
])("Отклоняет посторонний адрес %s до запроса", async (href) => {
  expect((await resolve(href)).status).toBe(400);
  expect(request).not.toHaveBeenCalled();
});
