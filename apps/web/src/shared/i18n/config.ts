import type { IntlError } from "next-intl";

import enMessages from "../../../public/i18n/en.json";

export const LOCALES = {
  en: { code: "en", name: "English", nativeName: "English", enabled: true },
  ru: { code: "ru", name: "Russian", nativeName: "Русский", enabled: true },
  de: { code: "de", name: "German", nativeName: "Deutsch", enabled: true },
  fr: { code: "fr", name: "French", nativeName: "Français", enabled: true },
} as const;

export type SupportedLocaleCode = keyof typeof LOCALES;
export type ISupportedLocale = (typeof LOCALES)[SupportedLocaleCode];

export const ALL_LOCALES = Object.values(LOCALES);
export const DEFAULT_LOCALE: SupportedLocaleCode = "en";

export const getLocale = (code: SupportedLocaleCode) => LOCALES[code];

export const isLocaleSupported = (
  code: string,
): code is SupportedLocaleCode => {
  return Object.prototype.hasOwnProperty.call(LOCALES, code);
};

export const resolveLocale = (
  code: string | null | undefined,
): SupportedLocaleCode => {
  if (!code || !isLocaleSupported(code)) return DEFAULT_LOCALE;
  const locale = LOCALES[code];
  return locale.enabled ? locale.code : DEFAULT_LOCALE;
};

const getEnglishMessage = (
  namespace: string | undefined,
  key: string,
): string | undefined => {
  const parts = (namespace ? `${namespace}.${key}` : key).split(".");
  let current: unknown = enMessages;
  for (const part of parts) {
    if (
      current === null ||
      typeof current !== "object" ||
      !Object.prototype.hasOwnProperty.call(current, part)
    )
      return undefined;
    current = (current as Record<string, unknown>)[part];
  }
  return typeof current === "string" ? current : undefined;
};

export const getMessageFallback = (e: {
  error: IntlError;
  key: string;
  namespace?: string;
}) =>
  getEnglishMessage(e.namespace, e.key) ??
  (e.namespace ? `${e.namespace}.${e.key}` : e.key);
