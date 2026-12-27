import { searchResources } from "./searchResources";

const id = (n: number) =>
  "00000000-0000-4000-8000-" + String(n).padStart(12, "0");
test("Оба запроса фильтруют профиль и курсор привязан к нему", async () => {
  const query = { sort: "updated" as const, limit: 2, profileId: id(1) };
  const fetchPage = jest.fn(fetcher.getMockImplementation()!);
  const page = await searchResources(query, "", fetchPage);
  expect(fetchPage.mock.calls).toHaveLength(2);
  for (const [url] of fetchPage.mock.calls)
    expect(url).toContain("profileId=" + id(1));
  await expect(searchResources({ ...query, profileId: id(2), cursor: page.nextCursor! }, "", fetchPage)).rejects.toThrow("Invalid cursor");
});

const updatedAt = "2026-11-28T00:00:00.000Z";
const row = (n: number) => ({ id: id(n), updatedAt, name: "Общее" });
const fetcher = jest.fn(async (input: string) => {
  const url = new URL(input.replace(/^undefined/, "http://gateway.test"));
  const kind = url.pathname.includes("notebooks") ? "notebook" : "board";
  const cursor = url.searchParams.get("cursor");
  const last =
    cursor && JSON.parse(Buffer.from(cursor, "base64url").toString()).id;
  const data = (kind === "board" ? [9, 8, 7, 1] : [8, 6, 5, 4])
    .map(row)
    .filter((x) => !last || x.id < last);
  const limit = Number(url.searchParams.get("limit"));
  return {
    ok: true,
    json: async () => ({
      items: data
        .slice(0, limit)
        .map((x) => ({ [kind]: x, accessRole: "OWNER" })),
      nextCursor: data.length > limit ? "more" : null,
    }),
  } as Response;
});

test("При равном времени выдаёт все доски и тетради один раз, включая одинаковые UUID разных типов", async () => {
  const seen: string[] = [];
  let cursor: string | null = null;
  do {
    const page = await searchResources(
      {
        sort: "updated",
        limit: 2,
        q: "тема",
        access: "shared",
        cursor: cursor ?? undefined,
      },
      "session=one",
      fetcher,
    );
    for (const item of page.items)
      seen.push(
        item.kind +
          ":" +
          (item.kind === "board"
            ? item.value.board
            : item.value.notebook
          ).id.slice(-1),
      );
    cursor = page.nextCursor;
  } while (cursor && seen.length < 15);
  expect(seen).toEqual([
    "board:9",
    "board:8",
    "notebook:8",
    "board:7",
    "notebook:6",
    "notebook:5",
    "notebook:4",
    "board:1",
  ]);
  for (const [url] of fetcher.mock.calls)
    expect(url).toContain("access=shared");
});

test("Повреждённый курсор отклоняется до обращения к сервисам", async () => {
  fetcher.mockClear();
  await expect(
    searchResources(
      { sort: "updated", limit: 2, cursor: "broken" },
      "",
      fetcher,
    ),
  ).rejects.toThrow("Invalid cursor");
  expect(fetcher).not.toHaveBeenCalled();
});

test("Смешанный список по имени использует порядок PostgreSQL для имён и границы страницы", async () => {
  const fetchByName = jest.fn(async (input: string, init: RequestInit) => {
    const url = new URL(input.replace(/^undefined/, "http://gateway.test"));
    if (url.pathname.endsWith("/name-order")) {
      expect(JSON.parse(init.body as string)).toEqual({
        entries: [
          { id: id(1), name: "Z" },
          { id: id(2), name: "a" },
        ],
      });
      return { ok: true, json: async () => [0, 1] } as Response;
    }
    const kind = url.pathname.includes("notebooks") ? "notebook" : "board";
    const item =
      kind === "board" ? { ...row(1), name: "Z" } : { ...row(2), name: "a" };
    return {
      ok: true,
      json: async () => ({
        items: url.searchParams.has("cursor") ? [] : [{ [kind]: item }],
        nextCursor: null,
      }),
    } as Response;
  });
  const first = await searchResources(
    { sort: "name", limit: 1 },
    "",
    fetchByName,
  );
  expect(first.items[0].kind).toBe("board");
  const second = await searchResources(
    { sort: "name", limit: 1, cursor: first.nextCursor! },
    "",
    fetchByName,
  );
  expect(second.items[0].kind).toBe("notebook");
  expect(second.nextCursor).toBeNull();
});
