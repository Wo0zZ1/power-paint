import { preferences } from "@/widgets/account-settings/model/preferences";
import { shortcut } from "@/widgets/dashboard/model/shortcut";

import { favoriteActions } from "./personal";

test("Доска и тетрадь с одним идентификатором сохраняются независимо", () => {
  const saved = [
    { kind: "board" as const, resourceId: "a", pinned: true, openedAt: null },
  ];
  expect(favoriteActions(saved, { kind: "notebook", resourceId: "a" })).toEqual(
    ["save", "pin"],
  );
  expect(favoriteActions(saved, saved[0])).toEqual(["remove", "unpin"]);
});
test("Переключатели передают обе настройки и обрабатывают отказ", async () => {
  const send = jest
    .fn()
    .mockResolvedValueOnce({ ok: true })
    .mockResolvedValueOnce({ ok: false });
  const data = { mentions: false, replies: true };
  await preferences(data, send);
  expect(send.mock.calls[0][1]).toMatchObject({
    method: "PUT",
    body: JSON.stringify(data),
  });
  await expect(preferences(data, send)).rejects.toThrow();
});
test("Палитра открывается по физической клавише K и не мешает вводу", () => {
  const event = {
    ctrlKey: true,
    code: "KeyK",
    isComposing: false,
  } as KeyboardEvent;
  expect(shortcut(event)).toBe(true);
  expect(shortcut({ ...event, isComposing: true } as KeyboardEvent)).toBe(
    false,
  );
  expect(shortcut({ ...event, altKey: true } as KeyboardEvent)).toBe(false);
});
