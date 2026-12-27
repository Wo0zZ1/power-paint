import { render, screen } from "@testing-library/react";
import type { Editor } from "@tiptap/core";

import { SelectionToolbar } from "./SelectionToolbar";
jest.mock("next-intl", () => ({ useTranslations: () => (key: string) => key }));
const editor = { isActive: () => false } as unknown as Editor;
test("Скрывает форматирование при пустом выделении и в режиме чтения", () => {
  const { rerender } = render(
    <SelectionToolbar editor={editor} selection={null} inset={null} editable />,
  );
  expect(screen.queryByRole("toolbar")).toBeNull();
  rerender(
    <SelectionToolbar
      editor={editor}
      selection={{ top: 60, left: 20 }}
      inset={null}
      editable={false}
    />,
  );
  expect(screen.queryByRole("toolbar")).toBeNull();
});
test("Сдвигает панель над открытой клавиатурой", () => {
  render(
    <SelectionToolbar
      editor={editor}
      selection={{ top: 60, left: 20 }}
      inset={250}
      editable
    />,
  );
  expect(screen.getByRole("toolbar", { name: "format" })).toHaveStyle({
    bottom: "250px",
  });
});
