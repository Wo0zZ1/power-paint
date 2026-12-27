import { ForbiddenException } from "@nestjs/common";
import { ExportService } from "../export/export.service";
import { PageSearchController } from "./page-search.controller";
import { DuplicateController } from "./duplicate.controller";
jest.mock("../config", () => ({ CONFIG: {} }));
test.each(["search", "pdf", "copy"])(
  "Не выдаёт результат после отзыва доступа во время чтения: %s",
  async (action) => {
    const list = jest.fn().mockResolvedValue([{ id: "page", title: "A" }]);
    const api = { list } as never;
    const collab = {
      getState: async () => {
        list.mockRejectedValue(new ForbiddenException());
        return new Uint8Array([0, 0]);
      },
      seedCopy: jest.fn(),
    } as never;
    const transaction = jest.fn();
    const result =
      action === "search"
        ? new PageSearchController(api, collab).find(
            "book",
            { q: "test" },
            "user",
          )
        : action === "pdf"
          ? new ExportService(
              api,
              { getOne: async () => ({ notebook: { name: "Book" } }) } as never,
              collab,
              {} as never,
              { render: jest.fn() } as never,
            ).notebook("book", "user")
          : new DuplicateController(
              {
                client: {
                  $transaction: transaction,
                  attachment: { findMany: async () => [] },
                },
              } as never,
              api,
              { getWorkspaceAccess: async () => "ADMIN" } as never,
              collab,
            ).duplicate("book", { workspaceId: "area", name: "Copy" }, "user");
    await expect(result).rejects.toMatchObject({ status: 403 });
    expect(transaction).not.toHaveBeenCalled();
  },
);
