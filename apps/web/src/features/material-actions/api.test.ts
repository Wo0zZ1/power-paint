import { action, list } from "./api";

test("Одинаковые идентификаторы приглашений не смешиваются", async () => {
  const send = jest
    .fn()
    .mockResolvedValue({
      ok: true,
      json: async () => [{ id: "a", incoming: true }],
    });
  const rows = await list("invitations", new AbortController().signal, send);
  expect(rows.map((row) => row.kind)).toEqual(["board", "notebook"]);
  await action({ ...rows[1], type: "accept" }, send);
  expect(send.mock.calls[2][0]).toBe("/api/notebooks/invitations/a/accept");
});
test("Перенос отправляет только целевую область и сообщает об отказе", async () => {
  const send = jest.fn().mockResolvedValue({ ok: false });
  await expect(
    action({ type: "move", kind: "board", id: "a", workspaceId: "b" }, send),
  ).rejects.toThrow();
  expect(JSON.parse(send.mock.calls[0][1].body)).toEqual({ workspaceId: "b" });
});
