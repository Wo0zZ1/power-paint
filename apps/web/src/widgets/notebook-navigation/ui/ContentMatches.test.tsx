import { act, fireEvent, render, screen } from "@testing-library/react";

import { ContentMatches } from "./ContentMatches";

jest.mock("next-intl", () => ({ useTranslations: () => (key: string) => key }));
test("Пропускает пустую порцию, подсвечивает результат и передаёт позицию", async () => {
  const original = global.fetch;
  jest.useFakeTimers();
  const hit = {
    pageId: "id",
    title: "Chapter",
    before: "a ",
    match: "Test",
    after: " b",
    anchor: "encoded",
  };
  const load = jest
    .fn()
    .mockResolvedValueOnce({
      ok: true,
      json: async () => ({ items: [], nextCursor: "cursor" }),
    })
    .mockResolvedValueOnce({
      ok: true,
      json: async () => ({ items: [hit], nextCursor: null }),
    });
  global.fetch = load;
  const select = jest.fn();
  try {
    const view = render(
      <ContentMatches
        notebookId="book"
        query=""
        onSelect={select}
        hasTitles={false}
      />,
    );
    view.rerender(
      <ContentMatches
        notebookId="book"
        query=" Test "
        onSelect={select}
        hasTitles={false}
      />,
    );
    await act(() => jest.advanceTimersByTimeAsync(499));
    expect(load).not.toHaveBeenCalled();
    await act(() => jest.advanceTimersByTimeAsync(1));
    expect(load.mock.calls[1][0]).toMatch(/q=Test&after=cursor/);
    expect(screen.getByText("Test").tagName).toBe("MARK");
    fireEvent.click(screen.getByRole("button", { name: /Chapter/ }));
    expect(select).toHaveBeenCalledWith(hit);
  } finally {
    global.fetch = original;
    jest.useRealTimers();
  }
});
