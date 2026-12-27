import { fireEvent, render, screen, act } from "@testing-library/react";

import { ResourceLinkForm, Backlinks } from "./ResourceLinks";

jest.mock("next-intl", () => ({ useTranslations: () => (key: string) => key }));
const fetcher = jest.fn();
const original = global.fetch;
beforeEach(() => {
  global.fetch = fetcher;
  fetcher.mockReset();
});
afterEach(() => {
  global.fetch = original;
  jest.useRealTimers();
});

test("Поиск по названию сохраняет выделенный текст и передаёт только внутренний адрес", async () => {
  jest.useFakeTimers();
  const save = jest.fn();
  const id = crypto.randomUUID();
  fetcher.mockResolvedValue({
    ok: true,
    json: async () => ({
      items: [{ kind: "board", value: { board: { name: "Design", id } } }],
    }),
  });
  render(<ResourceLinkForm initial="" save={save} />);
  fireEvent.change(screen.getByRole("textbox"), {
    target: { value: "  Des " },
  });
  await act(() => jest.advanceTimersByTimeAsync(499));
  expect(fetcher).not.toHaveBeenCalled();
  await act(() => jest.advanceTimersByTimeAsync(1));
  expect(fetcher.mock.calls[0][0]).toContain("q=Des");
  fireEvent.click(screen.getByRole("button", { name: /Design/ }));
  expect(save).toHaveBeenCalledWith("/boards/" + id);
});

test("Загружает обратные ссылки только при раскрытии", async () => {
  window.matchMedia = jest
    .fn()
    .mockReturnValue({
      matches: false,
      addEventListener: jest.fn(),
      removeEventListener: jest.fn(),
    });
  const id = crypto.randomUUID(),
    notebookId = crypto.randomUUID();
  fetcher.mockResolvedValue({
    ok: true,
    json: async () => [
      { id, notebookId, title: "Chapter", notebook: { name: "Notes" } },
    ],
  });
  render(<Backlinks pageId={crypto.randomUUID()} />);
  expect(fetcher).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: /backlinks/ }));
  expect(await screen.findByRole("link", { name: /Chapter/ })).toHaveAttribute(
    "href",
    `/notebooks/${notebookId}?page=${id}`,
  );
});
