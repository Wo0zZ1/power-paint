import { profileResources } from "./loadProfileResources";

const row = (id: string, ownerId: string, member?: string) => ({
  id,
  ownerId,
  members: member ? [{ userId: member }] : [],
  type: "team",
  workspaceId: "different",
});
const workspaces = jest
  .fn()
  .mockResolvedValue({
    items: [
      row("common", "other", "me"),
      row("public", "other"),
      { ...row("private", "me"), type: "personal" },
    ].map((workspace) => ({ workspace })),
    nextCursor: null,
  });
const resources = jest
  .fn()
  .mockResolvedValueOnce({
    items: [{ kind: "board", value: { board: row("unrelated", "another") } }],
    nextCursor: "more",
  })
  .mockResolvedValue({
    items: [
      { kind: "board", value: { board: row("public", "other") } },
      { kind: "board", value: { board: row("shared", "other", "me") } },
      {
        kind: "notebook",
        value: {
          notebook: { ...row("inherited", "another"), workspaceId: "common" },
        },
      },
      { kind: "notebook", value: { notebook: row("own", "me") } },
    ],
    nextCursor: null,
  });

it("не собирает сведения о совместной работе для гостя", async () => {
  expect(
    await profileResources(undefined, "other", workspaces, resources),
  ).toBeNull();
  expect(workspaces).not.toHaveBeenCalled();
  expect(resources).not.toHaveBeenCalled();
});
it("оставляет общее участие напрямую и через область даже после пустой страницы", async () => {
  const data = await profileResources("me", "other", workspaces, resources);
  expect(data?.workspaces.map((item) => item.workspace.id)).toEqual(["common"]);
  expect(data?.recent.map((item) => item.kind)).toEqual(["board", "notebook"]);
  expect(data?.recent[0].value).toMatchObject({ board: { id: "shared" } });
  expect(resources).toHaveBeenLastCalledWith("more");
});
