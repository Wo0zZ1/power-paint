import { WorkspaceRepository } from "./workspace.repository";

test("Удаление области на уровне БД запрещено при наличии досок в корзине", async () => {
  const remove = jest.fn().mockResolvedValue({ id: "workspace" });
  const repository = new WorkspaceRepository({
    client: { workspace: { delete: remove } },
  } as never);

  await repository.remove("workspace");

  expect(remove).toHaveBeenCalledWith(
    expect.objectContaining({
      where: {
        id: "workspace",
        boards: { none: { trash: { isNot: null } } },
      },
    }),
  );
});
