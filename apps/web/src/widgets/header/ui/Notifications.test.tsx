import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, screen } from "@testing-library/react";

import { loadPage } from "../model/feed";

import { Notifications } from "./Notifications";

jest.mock("next-intl", () => ({
  useTranslations: () => (key: string, values?: { count: number }) =>
    values ? key + " " + values.count : key,
  useFormatter: () => ({}),
}));
jest.mock("../model/feed", () => ({
  ...jest.requireActual("../model/feed"),
  loadPage: jest.fn(),
}));

test("при повторном открытии скрывает прошлое название до проверки доступа и после её сбоя", async () => {
  const request = jest.mocked(loadPage);
  const item = {
    id: "notice",
    kind: "board_access" as const,
    createdAt: "2026-12-01T10:00:00Z",
    readAt: null,
    readUrl: "/read",
    target: { id: "board", name: "Private board" },
    trashName: null,
    expiresAt: null,
  };
  const visible = { items: [item], failed: false, unread: 1, nextCursor: null };
  const pending = Promise.withResolvers<Awaited<ReturnType<typeof loadPage>>>();
  request
    .mockResolvedValueOnce(visible)
    .mockResolvedValueOnce(visible)
    .mockRejectedValueOnce(new Error("Access check failed"))
    .mockReturnValueOnce(pending.promise);
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  render(
    <QueryClientProvider client={client}>
      <Notifications actor="user" />
    </QueryClientProvider>,
  );
  const bell = await screen.findByRole("button", { name: "inbox.label 1" });
  fireEvent.click(bell);
  expect(
    await screen.findByRole("link", { name: /Private board/ }),
  ).toBeInTheDocument();
  fireEvent.click(bell);
  fireEvent.click(bell);
  expect(await screen.findByRole("alert")).toBeInTheDocument();
  expect(screen.queryByText("Private board")).not.toBeInTheDocument();
  expect(screen.queryByRole("link")).not.toBeInTheDocument();

  fireEvent.click(bell);
  fireEvent.click(bell);
  expect(screen.queryByText("Private board")).not.toBeInTheDocument();
  await act(async () =>
    pending.resolve({
      ...visible,
      items: [{ ...item, target: null }],
      failed: false,
    }),
  );
  expect(
    await screen.findByRole("button", { name: /inbox.board_access/ }),
  ).toBeInTheDocument();
  expect(screen.queryByRole("link")).not.toBeInTheDocument();
});

test("показывает название доски в уведомлении об обсуждении", async () => {
  jest.mocked(loadPage).mockResolvedValue({
    items: [
      {
        id: "notice",
        kind: "mention",
        createdAt: "2026-12-01T10:00:00Z",
        readAt: null,
        readUrl: "/read",
        boardId: "board",
        threadId: "thread",
        board: { name: "Roadmap" },
      },
    ],
    failed: false,
    unread: 1,
    nextCursor: null,
  });
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  render(
    <QueryClientProvider client={client}>
      <Notifications actor="user" />
    </QueryClientProvider>,
  );

  const bell = await screen.findByRole("button", { name: "inbox.label 1" });
  fireEvent.click(bell);
  const link = await screen.findByRole("link");
  expect(link).toHaveTextContent("Roadmap");
});
