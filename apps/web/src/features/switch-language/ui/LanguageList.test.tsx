/** @jest-environment jsdom */
jest.mock("next-intl", () => ({
  useTranslations: () => (key: string) => key,
}));

import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { DropdownMenu, DropdownMenuContent } from "@/shared/ui";

import { LanguageList } from "./LanguageList";

function renderMenu(locale = "en", onValueChange = jest.fn()) {
  render(
    <DropdownMenu open>
      <DropdownMenuContent>
        <LanguageList locale={locale} onValueChange={onValueChange} />
      </DropdownMenuContent>
    </DropdownMenu>,
  );
  return onValueChange;
}

describe("LanguageList в меню шапки", () => {
  test("Deutsch и Français доступны для выбора и не заблокированы", () => {
    renderMenu();

    for (const name of ["English", "Русский", "Deutsch", "Français"]) {
      const item = screen.getByRole("menuitemradio", { name });
      expect(item).not.toHaveAttribute("aria-disabled", "true");
      expect(item).not.toHaveAttribute("data-disabled");
    }
  });

  test("Выбор Deutsch вызывает onValueChange с кодом de", async () => {
    const user = userEvent.setup();
    const onValueChange = renderMenu();

    await user.click(screen.getByRole("menuitemradio", { name: "Deutsch" }));

    expect(onValueChange).toHaveBeenCalledWith("de");
  });
});
