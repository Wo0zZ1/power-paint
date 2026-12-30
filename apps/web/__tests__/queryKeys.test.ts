import { QueryClient } from "@tanstack/react-query";

import { dashboardKeys, workspacesKeys } from "@/shared/api/queryKeys";

import { boardsKeys } from "@/entities/board/model/queryKeys";
import { getBoardsQueryOption } from "@/entities/board/model/server-queries";
import { notebookPagesKeys } from "@/entities/notebook-page/model/queryKeys";
import { libraryKeys } from "@/entities/resource/model/queryKeys";
import {
  getWorkspacesQueryOption,
  getWorkspacesInfiniteQueryOption,
} from "@/entities/workspace/model/server-queries";

test("обновление досок области охватывает сетку и карусель, сохраняя соседнюю область и карточку", () => {
  const client = new QueryClient();
  const scope = { workspaceId: "w", userId: "u" };
  const keys = [
    boardsKeys.list(scope),
    boardsKeys.list({ ...scope, limit: 4 }),
    boardsKeys.list({ workspaceId: "other" }),
    boardsKeys.detail("w"),
  ];
  for (const key of keys) client.setQueryData(key, "old");
  client.setQueriesData({ queryKey: boardsKeys.workspace("w") }, "new");
  expect(keys.map((key) => client.getQueryData(key))).toEqual([
    "new",
    "new",
    "old",
    "old",
  ]);
  expect(
    getBoardsQueryOption({ ...scope, limit: 4, cookieString: "private" })
      .queryKey,
  ).toEqual(keys[1]);
  client.clear();
});

test("обычная и бесконечная выдача не делят запись, а серверная загрузка не добавляет cookie в ключ", () => {
  const filters = { type: "team" as const, manageable: true, limit: 4 };
  const list = getWorkspacesQueryOption({
    ...filters,
    cookieString: "private",
  }).queryKey;
  const infinite = getWorkspacesInfiniteQueryOption({
    type: "team",
    cookieString: "private",
  }).queryKey;
  expect(list).toEqual(workspacesKeys.list(filters));
  expect(infinite).toEqual(workspacesKeys.infinite("team"));
  expect(infinite).not.toEqual(list);
  expect(list).not.toEqual(
    workspacesKeys.list({ ...filters, manageable: false }),
  );
  expect(JSON.stringify([list, infinite])).not.toContain("private");
});

test("точечная отмена запроса страниц не затрагивает другого участника, гостя и другую тетрадь", async () => {
  const client = new QueryClient({
    defaultOptions: { queries: { networkMode: "always", retry: false } },
  });
  const scope = { notebookId: "a", actorId: "user" };
  const keys = [
    scope,
    { ...scope, actorId: "other" },
    { ...scope, actorId: null },
    { ...scope, notebookId: "b" },
  ].map(notebookPagesKeys.list);
  const pending = Promise.withResolvers<string>();
  const jobs = keys.map((queryKey) =>
    client.fetchQuery({ queryKey, queryFn: () => pending.promise }),
  );
  const results = Promise.allSettled(jobs);
  await client.cancelQueries({
    queryKey: notebookPagesKeys.list(scope),
    exact: true,
  });
  pending.resolve("ready");
  expect((await results).map((row) => row.status)).toEqual([
    "rejected",
    "fulfilled",
    "fulfilled",
    "fulfilled",
  ]);
  client.clear();
});

test("ключ названий фиксирует состав и закрепление библиотеки на момент запроса", () => {
  const row = {
    kind: "board" as const,
    resourceId: "a",
    pinned: false,
    openedAt: null,
  };
  const original = libraryKeys.names("actor", "favorites", [row]);
  row.pinned = true;
  expect(original).not.toEqual(libraryKeys.names("actor", "favorites", [row]));
  expect(libraryKeys.list("actor", "history")).not.toEqual(
    libraryKeys.list("other", "history"),
  );
  expect(dashboardKeys.section("boards", "limit=5")).not.toEqual(
    dashboardKeys.section("boards", "limit=10"),
  );
});
