import { mentionAt, insertMention } from "./mention";

test("Подсказки учитывают курсор и пробел в имени, игнорируют адрес почты", () => {
  expect(mentionAt("Пишу @Анна О завтра", 12)).toEqual({
    start: 5,
    query: "Анна О",
  });
  expect(mentionAt("mail@foo", 8)).toBeNull();
  expect(mentionAt("@", 1)).toEqual({ start: 0, query: "" });
});
test("Выбор участника сохраняет продолжение фразы и возвращает курсор", () => {
  expect(insertMention("Кто @Ан, скажи", 4, 7, "Анна")).toEqual({
    text: "Кто @Анна, скажи",
    caret: 9,
  });
  expect(insertMention("@", 0, 1, "Анна")).toEqual({
    text: "@Анна ",
    caret: 6,
  });
});
