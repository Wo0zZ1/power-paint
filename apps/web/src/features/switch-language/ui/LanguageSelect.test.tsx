/** @jest-environment jsdom */
const updateProfile = jest.fn();
const changeLocale = jest.fn();

jest.mock("next-intl", () => ({
  useLocale: () => "en",
}));

jest.mock("@/entities/user", () => ({
  useUpdateProfileMutation: () => ({ mutate: updateProfile }),
}));

jest.mock("../models/changeLocaleAction", () => ({
  changeLocaleAction: (value: string) => changeLocale(value),
}));

import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { LanguageSelect } from "./LanguageSelect";

beforeAll(() => {
  if (!HTMLElement.prototype.hasPointerCapture)
    HTMLElement.prototype.hasPointerCapture = () => false;
  if (!HTMLElement.prototype.setPointerCapture)
    HTMLElement.prototype.setPointerCapture = () => undefined;
  if (!HTMLElement.prototype.releasePointerCapture)
    HTMLElement.prototype.releasePointerCapture = () => undefined;
  if (!HTMLElement.prototype.scrollIntoView)
    HTMLElement.prototype.scrollIntoView = () => undefined;
});

describe("LanguageSelect в настройках аккаунта", () => {
  beforeEach(() => {
    updateProfile.mockReset();
    changeLocale.mockReset();
  });

  test("Выбор Deutsch не заблокирован и сохраняет и профиль, и cookie локали", async () => {
    const user = userEvent.setup();
    render(<LanguageSelect userId="user-1" />);

    const trigger = screen.getByRole("combobox");
    trigger.focus();
    await user.keyboard("{ArrowDown}");

    const german = await screen.findByRole("option", { name: "Deutsch" });
    expect(german).not.toHaveAttribute("aria-disabled", "true");
    expect(german).not.toHaveAttribute("data-disabled");
    expect(
      screen.getByRole("option", { name: "Français" }),
    ).not.toHaveAttribute("data-disabled");

    await user.click(german);

    expect(updateProfile).toHaveBeenCalledWith({
      userId: "user-1",
      data: { locale: "de" },
    });
    expect(changeLocale).toHaveBeenCalledWith("de");
  });
});
