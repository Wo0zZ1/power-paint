import { act, fireEvent, render, screen } from "@testing-library/react";

import { loadInbox } from "../model/inbox";

import { Notifications } from "./Notifications";

jest.mock("next-intl", () => ({
  useTranslations: () => (key: string, values?: { count: number }) =>
    values ? key + " " + values.count : key,
  useFormatter: () => ({}),
}));
jest.mock("../model/inbox", () => ({
  ...jest.requireActual("../model/inbox"),
  loadInbox: jest.fn(),
}));

test("при повторном открытии скрывает прошлое название до проверки доступа", async () => {
  const request = jest.mocked(loadInbox);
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
  const visible = { items: [item], failed: false };
  const pending =
    Promise.withResolvers<Awaited<ReturnType<typeof loadInbox>>>();
  request
    .mockResolvedValueOnce(visible)
    .mockResolvedValueOnce(visible)
    .mockReturnValueOnce(pending.promise);
  render(<Notifications />);
  const bell = await screen.findByRole("button", { name: "inbox.label 1" });
  fireEvent.click(bell);
  expect(
    await screen.findByRole("link", { name: /Private board/ }),
  ).toBeInTheDocument();
  fireEvent.click(bell);
  fireEvent.click(bell);
  expect(screen.queryByText("Private board")).not.toBeInTheDocument();
  await act(async () =>
    pending.resolve({ items: [{ ...item, target: null }], failed: false }),
  );
  expect(
    screen.getByRole("button", { name: /inbox.board_access/ }),
  ).toBeInTheDocument();
  expect(screen.queryByRole("link")).not.toBeInTheDocument();
});
