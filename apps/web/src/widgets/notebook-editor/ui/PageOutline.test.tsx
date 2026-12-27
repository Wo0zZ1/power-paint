import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { useState } from "react";

import { PageOutline } from "./PageOutline";

jest.mock("next-intl", () => ({ useTranslations: () => (key: string) => key }));
test("Раскрывает разделы при наведении, закрепляет и прокручивает к заголовку", () => {
  const select = jest.fn();
  const media = Object.assign(new EventTarget(), { matches: false });
  window.matchMedia = jest.fn().mockImplementation(() => media);
  render(
    <PageOutline
      headings={[{ position: 7, title: "Section" }]}
      onSelect={select}
    />,
  );
  const rail = screen.getByRole("navigation", { name: "outline" });
  expect(screen.queryByRole("button", { name: "Section" })).toBeNull();
  fireEvent.mouseEnter(rail);
  fireEvent.click(screen.getByRole("button", { name: "pin" }));
  fireEvent.mouseLeave(rail);
  fireEvent.click(screen.getByRole("button", { name: "Section" }));
  expect(select).toHaveBeenCalledWith(7);
});

test.each([
  [1023, true],
  [1024, false],
])(
  "На ширине %i скрывает мобильную панель согласно порогу",
  (width, hidden) => {
    window.matchMedia = jest.fn().mockImplementation((query: string) =>
      Object.assign(new EventTarget(), {
        matches: query === "(max-width: 1023px)" && Number(width) < 1024,
      }),
    );
    render(<PageOutline headings={[]} onSelect={jest.fn()} />);
    expect(screen.queryByRole("navigation") === null).toBe(hidden);
  },
);

test("Выбор раздела закрывает диалог, возвращает фокус и прокручивает к заголовку", async () => {
  window.matchMedia = jest
    .fn()
    .mockImplementation(() =>
      Object.assign(new EventTarget(), { matches: true }),
    );
  const onSelect = jest.fn(() => {
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Страница" })).toHaveFocus();
  });
  function Page() {
    const [trigger, setTrigger] = useState<HTMLButtonElement | null>(null);
    return (
      <>
        <button
          type="button"
          onClick={(event) => setTrigger(event.currentTarget)}
        >
          Страница
        </button>
        <PageOutline
          headings={[{ position: 7, title: "Наблюдения" }]}
          onSelect={onSelect}
          mobileOutline={
            trigger ? { trigger, close: () => setTrigger(null) } : undefined
          }
        />
      </>
    );
  }
  render(<Page />);
  fireEvent.click(screen.getByRole("button", { name: "Страница" }));
  expect(screen.getByRole("dialog", { name: "outline" })).toBeVisible();
  expect(screen.queryByRole("navigation")).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Наблюдения" }));
  await waitFor(() => expect(onSelect).toHaveBeenCalledWith(7));
});

test("Показывает пустое оглавление и позволяет закрыть его клавишей Escape", () => {
  window.matchMedia = jest
    .fn()
    .mockImplementation(() =>
      Object.assign(new EventTarget(), { matches: true }),
    );
  const close = jest.fn();
  render(
    <PageOutline
      headings={[]}
      onSelect={jest.fn()}
      mobileOutline={{ close, trigger: document.createElement("button") }}
    />,
  );

  expect(screen.getByRole("dialog", { name: "outline" })).toBeVisible();
  expect(screen.getByText("outlineEmpty")).toBeVisible();
  expect(screen.getByRole("button", { name: "closeOutline" })).toBeVisible();
  fireEvent.keyDown(document, { key: "Escape" });
  expect(close).toHaveBeenCalledTimes(1);
});
