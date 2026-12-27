import { NotFoundException } from "@nestjs/common";
import { BacklinksController } from "./backlinks.controller";

const id = crypto.randomUUID();
const pageId = crypto.randomUUID();
const source = crypto.randomUUID();
const boards = {
  getBoardAccess: jest.fn(),
  visibleWorkspaceIds: jest.fn().mockResolvedValue(["shared"]),
};
const collab = { backlinks: jest.fn().mockResolvedValue([source]) };
const pages = { getOne: jest.fn() };
const findMany = jest.fn().mockResolvedValue([]);
const controller = new BacklinksController(
  { client: { notebookPage: { findMany } } } as never,
  { visibleNotebooks: () => ({ ownerId: "reader" }) } as never,
  boards as never,
  collab as never,
  pages as never,
);

beforeEach(() => {
  jest.clearAllMocks();
});

test("Скрывает ссылки на недоступную доску до чтения индекса", async () => {
  boards.getBoardAccess.mockResolvedValue("NONE");
  await expect(controller.board(id, "reader")).rejects.toThrow(
    NotFoundException,
  );
  expect(collab.backlinks).not.toHaveBeenCalled();
});

test("Фильтрует удалённые и скрытые страницы до выдачи, учитывает области", async () => {
  pages.getOne.mockResolvedValue({ page: { notebookId: id } });
  await controller.page(pageId, "reader");
  expect(collab.backlinks).toHaveBeenCalledWith([
    `/notebooks/${id}`,
    `/notebooks/${id}?page=${pageId}`,
  ]);
  expect(findMany).toHaveBeenCalledWith(
    expect.objectContaining({
      where: {
        id: { in: [source], not: pageId },
        deletedAt: null,
        notebook: {
          OR: [{ ownerId: "reader" }, { workspaceId: { in: ["shared"] } }],
          trash: null,
        },
      },
    }),
  );
});
