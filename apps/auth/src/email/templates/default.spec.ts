import { readFileSync } from "node:fs";
import path from "node:path";

import { loadMessages } from "./default";

type EmailTree = { [key: string]: string | EmailTree };

const leafPaths = (obj: EmailTree, prefix = ""): string[] =>
  Object.entries(obj).flatMap(([key, value]) => {
    const full = prefix ? `${prefix}.${key}` : key;
    return typeof value === "string" ? [full] : leafPaths(value, full);
  });

const readFileJson = (name: string): EmailTree =>
  JSON.parse(
    readFileSync(path.join(__dirname, "..", "i18n", `${name}.json`), "utf-8"),
  ) as EmailTree;

describe("Переводы писем auth", () => {
  const en = loadMessages("en");

  test("Немецкий и французский пакеты писем загружаются и переведены, а не скопированы из английского", () => {
    const de = loadMessages("de");
    const fr = loadMessages("fr");

    expect(de.email.signup.subject).toBe("Bestätige deine E-Mail-Adresse");
    expect(de.email.reset.subject).toBe("Passwort zurücksetzen");
    expect(fr.email.signup.subject).toBe("Confirmez votre adresse e-mail");
    expect(fr.email.reset.subject).toBe(
      "Réinitialisation de votre mot de passe",
    );

    for (const pack of [de, fr]) {
      expect(pack.email.signup.greeting).not.toBe(en.email.signup.greeting);
      expect(pack.email.reset.message).not.toBe(en.email.reset.message);
      expect(pack.email.signup.greeting).toContain("{name}");
      expect(pack.email.signup.rights).toContain("{year}");
      expect(pack.email.reset.rights).toContain("{year}");
    }
  });

  test.each(["en", "ru", "de", "fr"])(
    "Набор ключей пакета %s совпадает с английским",
    (locale) => {
      expect(leafPaths(loadMessages(locale)).sort()).toEqual(
        leafPaths(en as unknown as EmailTree).sort(),
      );
    },
  );

  test("Неизвестная локаль и попытка выхода из каталога откатываются на английский без ошибки", () => {
    for (const unsafe of ["xx", "", "../../package", "../i18n/ru", "de.json"]) {
      expect(loadMessages(unsafe)).toEqual(en);
    }
  });
});
