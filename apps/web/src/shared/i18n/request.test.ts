/** @jest-environment jsdom */
const getCookie = jest.fn();

jest.mock("next/headers", () => ({
  cookies: jest.fn(async () => ({
    get: (name: string) => (name === "locale" ? getCookie() : undefined),
  })),
}));

jest.mock("next-intl/server", () => ({
  getRequestConfig: (fn: unknown) => fn,
}));

import deJson from "../../../public/i18n/de.json";
import enJson from "../../../public/i18n/en.json";
import frJson from "../../../public/i18n/fr.json";

import requestConfig from "./request";

describe("Серверная конфигурация локали из cookie", () => {
  beforeEach(() => {
    getCookie.mockReset();
  });

  test("Cookie de загружает немецкие сообщения и locale de", async () => {
    getCookie.mockReturnValue({ value: "de" });
    const config = await requestConfig({
      requestLocale: Promise.resolve(undefined),
    });
    expect(config.locale).toBe("de");
    expect(config.messages).toEqual(deJson);
  });

  test("Cookie fr загружает французские сообщения и locale fr", async () => {
    getCookie.mockReturnValue({ value: "fr" });
    const config = await requestConfig({
      requestLocale: Promise.resolve(undefined),
    });
    expect(config.locale).toBe("fr");
    expect(config.messages).toEqual(frJson);
  });

  test.each(["../../etc/passwd", "xx", "es", ""])(
    "Недопустимая cookie %p откатывается на английский без ошибки чтения файла",
    async (value) => {
      getCookie.mockReturnValue({ value });
      const config = await requestConfig({
        requestLocale: Promise.resolve(undefined),
      });
      expect(config.locale).toBe("en");
      expect(config.messages).toEqual(enJson);
    },
  );

  test("Отсутствующая cookie откатывается на английский", async () => {
    getCookie.mockReturnValue(undefined);
    const config = await requestConfig({
      requestLocale: Promise.resolve(undefined),
    });
    expect(config.locale).toBe("en");
    expect(config.messages).toEqual(enJson);
  });
});
