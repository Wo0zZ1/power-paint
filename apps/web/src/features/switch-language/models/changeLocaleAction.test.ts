/** @jest-environment jsdom */
const cookieSet = jest.fn();

jest.mock("next/headers", () => ({
  cookies: jest.fn(async () => ({ set: cookieSet })),
}));

import { changeLocaleAction } from "./changeLocaleAction";

describe("changeLocaleAction", () => {
  beforeEach(() => {
    cookieSet.mockReset();
  });

  test.each(["de", "fr", "ru", "en"])(
    "Сохраняет включённую локаль %s в cookie",
    async (locale) => {
      await changeLocaleAction(locale);
      expect(cookieSet).toHaveBeenCalledWith("locale", locale);
    },
  );

  test.each(["es", "../../etc/passwd", ""])(
    "Для неподдерживаемого значения %p не записывает сырую строку в cookie",
    async (locale) => {
      await changeLocaleAction(locale);
      expect(cookieSet).not.toHaveBeenCalledWith("locale", locale);
      if (cookieSet.mock.calls.length > 0)
        expect(cookieSet).toHaveBeenCalledWith("locale", "en");
    },
  );
});
