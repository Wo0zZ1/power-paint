import { QueryClient, useQuery, type QueryKey } from "@tanstack/react-query";

import { useGetOwnProfileQuery, useGetUsersQuery } from "./queries";
import { getOwnProfileQueryOption } from "./server-queries";

jest.mock("@tanstack/react-query", () => ({
  ...jest.requireActual("@tanstack/react-query"),
  useQuery: jest.fn(),
}));

test("поиск me не заменяет профиль в кеше после серверной загрузки", () => {
  const client = new QueryClient();
  const server = getOwnProfileQueryOption({ cookieString: "session=private" });
  useGetOwnProfileQuery();
  useGetUsersQuery({ query: "me" });
  const [[profile], [search]] = jest.mocked(useQuery).mock.calls;
  const serverKey: QueryKey = server.queryKey;
  client.setQueryData(serverKey, { id: "owner" });
  client.setQueryData(search.queryKey, [{ id: "match" }]);
  expect(client.getQueryData(profile.queryKey)).toEqual({ id: "owner" });
  expect(client.getQueryData(search.queryKey)).toEqual([{ id: "match" }]);
  client.clear();
});
