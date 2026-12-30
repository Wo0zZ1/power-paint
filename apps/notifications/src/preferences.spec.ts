import {
  accessChanges,
  defaultNotificationPreferences,
} from "@power-paint/contracts";
import { emailEnabled } from "./preferences";

test("по умолчанию письма включены для приглашений, отзыва прав и удаления", () => {
  const settings = defaultNotificationPreferences;
  for (const kind of [
    "invitation",
    "revoked",
    "board_reminder",
    "notebook_reminder",
    "board_deleted",
    "notebook_deleted",
  ] as const)
    expect(emailEnabled(kind, settings)).toBe(true);
  for (const kind of ["access", "reply", "mention"] as const)
    expect(emailEnabled(kind, settings)).toBe(false);
});
test("владелец может выключить письма категории кроме оповещений безопасности", () => {
  const settings = {
    ...defaultNotificationPreferences,
    trash: { inApp: true, email: false },
  };
  expect(emailEnabled("board_deleted", settings)).toBe(false);
  expect(emailEnabled("new_device", settings)).toBe(true);
  expect(emailEnabled("password_changed", settings)).toBe(true);
});
test("смена роли и передача владения с сохранением членства не считаются отзывом прав", () => {
  const before = {
    ownerId: "a",
    members: [
      { userId: "b", role: "viewer" },
      { userId: "c", role: "editor" },
    ],
    accessLevel: "private",
  };
  const changes = accessChanges(before, {
    ownerId: "b",
    members: [{ userId: "a", role: "editor" }],
  });
  expect(changes).toEqual(
    expect.arrayContaining([
      { recipientId: "a", revoked: false },
      { recipientId: "b", revoked: false },
      { recipientId: "c", revoked: true },
    ]),
  );
});
