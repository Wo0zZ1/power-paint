import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

export const baseUrl = process.env.PUBLIC_BASE_URL;

export const currentYear = new Date().getFullYear();

type EmailMessages = typeof import("../i18n/en.json");

const i18nDir = path.join(__dirname, "..", "i18n");

// Переводы читаются с диска, а не импортом: сборка Nest не кладёт JSON в dist
// автоматически, он копируется отдельным шагом. Неизвестная локаль - на английский.
export const loadMessages = (locale: string): EmailMessages => {
  const candidate = path.join(i18nDir, `${locale}.json`);
  const filePath =
    /^[a-z]{2}$/.test(locale) && existsSync(candidate)
      ? candidate
      : path.join(i18nDir, "en.json");

  return JSON.parse(readFileSync(filePath, "utf-8")) as EmailMessages;
};
