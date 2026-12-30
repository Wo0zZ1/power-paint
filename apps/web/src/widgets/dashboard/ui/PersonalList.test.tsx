import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen } from "@testing-library/react";

import type { LibraryRow } from "@/entities/resource/model/library";

import { PersonalList } from "./PersonalList";

jest.mock("next-intl", () => ({
  useTranslations: () => (key: string) => key,
  useFormatter: () => ({ dateTime: (value: Date) => value.toISOString() }),
}));
jest.mock("@/features/personal-library/useFavorites", () => ({
  useFavorites: () => ({
    rows: { data: [] },
    change: { isPending: false, mutate: jest.fn() },
  }),
}));
jest.mock("@/entities/resource/model/queries", () => ({
  ...jest.requireActual("@/entities/resource/model/queries"),
  useLibraryNames: (_actor: string, _list: string, entries?: LibraryRow[]) => ({
    data: (entries ?? []).map((entry) => ({
      ...entry,
      name: entry.resourceId === firstId ? "First board" : "Second board",
    })),
    isPending: false,
    isError: false,
    isFetching: false,
  }),
}));

const originalFetch = globalThis.fetch;
const firstId = "30000000-0000-4000-8000-000000000001";
const secondId = "30000000-0000-4000-8000-000000000002";
const row = (resourceId: string) => ({
  kind: "board" as const,
  resourceId,
  pinned: false,
  openedAt: null,
});

test("Кнопка «Ещё» загружает следующую страницу истории с сервера", async () => {
  const request = jest.fn().mockImplementation((input) => {
    const url = String(input);
    const page = url.endsWith("/history")
      ? { items: [row(firstId)], nextCursor: "next" }
      : { items: [row(secondId)], nextCursor: null };
    return Promise.resolve({ ok: true, json: async () => page });
  });
  globalThis.fetch = request;
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  render(
    <QueryClientProvider client={client}>
      <PersonalList actor="user" list="history" />
    </QueryClientProvider>,
  );

  expect(
    await screen.findByRole("link", { name: "First board" }),
  ).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "more" }));

  expect(
    await screen.findByRole("link", { name: "Second board" }),
  ).toBeInTheDocument();
  expect(request).toHaveBeenCalledTimes(2);
  expect(request.mock.calls[1][0]).toBe(
    "/api/users/me/library/history?cursor=next",
  );
});

test("Ошибка следующей страницы сохраняет записи и повторяет тот же запрос", async () => {
  const request = jest
    .fn()
    .mockResolvedValueOnce({
      ok: true,
      json: async () => ({ items: [row(firstId)], nextCursor: "next" }),
    })
    .mockResolvedValueOnce({ ok: false, status: 503 })
    .mockResolvedValueOnce({
      ok: true,
      json: async () => ({ items: [row(secondId)], nextCursor: null }),
    });
  globalThis.fetch = request;
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  render(
    <QueryClientProvider client={client}>
      <PersonalList actor="user" list="history" />
    </QueryClientProvider>,
  );
  expect(
    await screen.findByRole("link", { name: "First board" }),
  ).toBeInTheDocument();

  fireEvent.click(screen.getByRole("button", { name: "more" }));
  const retry = await screen.findByRole("button", { name: "retry" });
  expect(screen.getByRole("link", { name: "First board" })).toBeInTheDocument();
  fireEvent.click(retry);

  expect(
    await screen.findByRole("link", { name: "Second board" }),
  ).toBeInTheDocument();
  expect(screen.getByRole("link", { name: "First board" })).toBeInTheDocument();
  expect(request.mock.calls.map(([url]) => url)).toEqual([
    "/api/users/me/library/history",
    "/api/users/me/library/history?cursor=next",
    "/api/users/me/library/history?cursor=next",
  ]);
});

afterEach(() => {
  if (originalFetch) globalThis.fetch = originalFetch;
  else Reflect.deleteProperty(globalThis, "fetch");
});
