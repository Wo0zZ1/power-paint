jest.mock("../config", () => ({
  CONFIG: {
    DOCUMENTS_TABLE: "collab.yjs_documents",
    BOARDS_SERVICE_URL: "http://boards",
    NOTEBOOKS_SERVICE_URL: "http://notebooks",
    ACCESS_CHECK_TIMEOUT_MS: 1000,
  },
}));
jest.mock("../pool", () => ({ getPool: jest.fn() }));

import { getPool } from "../pool";
import { checkCopies } from "./copy-check";

const id = crypto.randomUUID();
const page = "notebook-page:" + id;

function batch(name: string) {
  const query = jest
    .fn()
    .mockResolvedValueOnce({ rows: [{ document_name: name, revision: "77" }] });
  jest.mocked(getPool).mockReturnValue({ query } as never);
  return query;
}

test("Удаляет только неизменённую копию страницы при явном отсутствии метаданных", async () => {
  const query = batch(page);
  const send = jest
    .fn()
    .mockResolvedValue(Response.json({ id, exists: false }));
  await checkCopies(send);
  expect(send.mock.calls[0][0].toString()).toBe(
    "http://notebooks/internal/notebook-pages/" + id + "/exists",
  );
  expect(query).toHaveBeenLastCalledWith(
    expect.stringMatching(
      /DELETE [\s\S]*copy_check_at IS NOT NULL[\s\S]*xmin::text/,
    ),
    [page, "77"],
  );
});

test("Существующая доска снимается с проверки без удаления", async () => {
  const query = batch(id);
  await checkCopies(async () => Response.json({ id, exists: true }));
  expect(query).toHaveBeenLastCalledWith(
    expect.stringContaining("SET copy_check_at = NULL"),
    [id, "77"],
  );
});

test.each([
  new Response(null, { status: 404 }),
  Response.json({ id: "other", exists: false }),
  Response.json({ accessRole: "NONE" }),
])("Ошибка или неполный ответ не разрешают удаление %#", async (response) => {
  const query = batch(page);
  await checkCopies(async () => response);
  expect(query).toHaveBeenCalledTimes(1);
});
