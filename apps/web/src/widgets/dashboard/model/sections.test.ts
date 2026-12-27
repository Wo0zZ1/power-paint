import { QueryClient } from "@tanstack/react-query";

import { sectionOptions } from "./sections";

const originalFetch = global.fetch;

afterEach(() => {
  global.fetch = originalFetch;
});

test("Поиск ресурсов передаёт фильтры, лимит, курсор и не кеширует запрос", async () => {
  const fetchMock = jest.fn().mockResolvedValue({
    ok: true,
    json: async () => ({ items: [], nextCursor: "next" }),
  });
  global.fetch = fetchMock;
  const client = new QueryClient();
  const options = sectionOptions("boards", { q: "Физика" }, 6);

  const result = await client.fetchInfiniteQuery({
    ...options,
    initialPageParam: "cursor-1",
  });

  expect(result.pages[0]).toEqual({ items: [], nextCursor: "next" });
  const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
  const parsed = new URL(url, "http://localhost");
  expect(parsed.searchParams.get("q")).toBe("Физика");
  expect(parsed.searchParams.get("type")).toBe("board");
  expect(parsed.searchParams.get("limit")).toBe("6");
  expect(parsed.searchParams.get("cursor")).toBe("cursor-1");
  expect(init.cache).toBe("no-store");
});
