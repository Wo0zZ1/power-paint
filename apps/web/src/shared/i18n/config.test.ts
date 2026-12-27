/** @jest-environment jsdom */
import type { IntlError } from "next-intl";

import deJson from "../../../public/i18n/de.json";
import enJson from "../../../public/i18n/en.json";
import frJson from "../../../public/i18n/fr.json";
import ruJson from "../../../public/i18n/ru.json";

import {
  DEFAULT_LOCALE,
  LOCALES,
  getMessageFallback,
  resolveLocale,
} from "./config";

type Tree = { [key: string]: string | Tree };

const leafKeys = (tree: Tree, prefix = ""): string[] =>
  Object.entries(tree).flatMap(([key, value]) => {
    const path = prefix ? `${prefix}.${key}` : key;
    return typeof value === "string" ? [path] : leafKeys(value, path);
  });

const readLeaf = (tree: Tree, path: string): string => {
  let current: string | Tree = tree;
  for (const part of path.split(".")) {
    if (typeof current === "string") throw new Error(`Not a leaf at ${path}`);
    const next: string | Tree | undefined = current[part];
    if (next === undefined) throw new Error(`Missing key ${path}`);
    current = next;
  }
  if (typeof current !== "string") throw new Error(`Not a string at ${path}`);
  return current;
};

const tokens = (text: string): string[] =>
  [
    ...[...text.matchAll(/\{\s*([a-zA-Z_][\w]*)\s*[,}]/g)].map(
      (m) => `{${m[1]}}`,
    ),
    ...[...text.matchAll(/<(\/?[a-zA-Z][\w-]*)>/g)].map((m) => `<${m[1]}>`),
  ].sort();

const intlError = {} as IntlError;

describe("Конфигурация локалей", () => {
  test("Немецкий и французский включены наравне с русским и английским", () => {
    expect(LOCALES.en.enabled).toBe(true);
    expect(LOCALES.ru.enabled).toBe(true);
    expect(LOCALES.de.enabled).toBe(true);
    expect(LOCALES.fr.enabled).toBe(true);
  });

  test.each([
    ["en", "en"],
    ["ru", "ru"],
    ["de", "de"],
    ["fr", "fr"],
  ])("resolveLocale принимает включённую локаль %s", (input, expected) => {
    expect(resolveLocale(input)).toBe(expected);
  });

  test.each([
    undefined,
    null,
    "",
    "es",
    "../../etc/passwd",
    "DE",
    "de-DE",
    "ru.json",
  ])(
    "resolveLocale для небезопасного значения %p возвращает DEFAULT_LOCALE",
    (input) => {
      expect(resolveLocale(input)).toBe(DEFAULT_LOCALE);
    },
  );
});

describe("Fallback отсутствующих переводов", () => {
  test("При отсутствии ключа отдаёт английский текст с неймспейсом", () => {
    expect(
      getMessageFallback({
        error: intlError,
        namespace: "workspace",
        key: "empty",
      }),
    ).toBe(enJson.workspace.empty);
  });

  test("При отсутствии ключа верхнего уровня отдаёт английский текст", () => {
    expect(getMessageFallback({ error: intlError, key: "save" })).toBe(
      enJson.save,
    );
  });

  test("Если ключа нет даже в английском, возвращает полный путь ключа", () => {
    expect(
      getMessageFallback({
        error: intlError,
        namespace: "notebook",
        key: "totally_missing",
      }),
    ).toBe("notebook.totally_missing");
  });
});

describe.each([
  ["de", deJson as Tree],
  ["fr", frJson as Tree],
  ["ru", ruJson as Tree],
  ["en", enJson as Tree],
])("Полнота локали %s", (code, tree) => {
  const enTree = enJson as Tree;

  test("Набор ключей полностью совпадает с английской локалью", () => {
    const keys = leafKeys(tree).sort();
    expect(keys).toEqual(leafKeys(enTree).sort());
  });

  test("Все строки непустые", () => {
    for (const key of leafKeys(tree))
      expect(readLeaf(tree, key).trim().length).toBeGreaterThan(0);
  });

  test("Плейсхолдеры и теги разметки совпадают с английской локалью у каждого ключа", () => {
    for (const key of leafKeys(enTree)) {
      expect({ key, tokens: tokens(readLeaf(tree, key)) }).toEqual({
        key,
        tokens: tokens(readLeaf(enTree, key)),
      });
    }
  });

  if (code === "de" || code === "fr") {
    test("Перевод реально выполнен, а не скопирован из английского", () => {
      const keys = leafKeys(enTree);
      const translated = keys.filter(
        (key) => readLeaf(tree, key) !== readLeaf(enTree, key),
      );
      expect(translated.length / keys.length).toBeGreaterThan(0.7);
    });
  }
});

test("Новые недостающие ключи присутствуют во всех четырёх локалях", () => {
  expect(readLeaf(deJson as Tree, "notebook.editor.formula")).toBe("Formel");
  expect(readLeaf(frJson as Tree, "notebook.editor.formula")).toBe("Formule");
  expect(readLeaf(enJson as Tree, "notebook.editor.formula")).toBe("Formula");
  expect(readLeaf(ruJson as Tree, "notebook.editor.formula")).toBe("Формула");
});
