import { ForbiddenException } from "@nestjs/common";
import { applyUpdate, Doc, encodeStateAsUpdate, XmlElement } from "yjs";

import { RecoveryService } from "./recovery.service";

describe("RecoveryService", () => {
  const pages = {
    findById: jest.fn(),
    reserveRecoveryPage: jest.fn(),
    publishRecoveryPage: jest.fn(),
    copyAttachments: jest.fn(),
  };
  const notebooks = { getOne: jest.fn() };
  const collab = { getState: jest.fn(), restore: jest.fn() };
  const service = new RecoveryService(
    pages as never,
    notebooks as never,
    collab as never,
  );
  const input = {
    clientPageId: "new-page",
    operationId: "operation-1",
    title: "Recovered",
    state: Buffer.from([0, 0]).toString("base64"),
  };

  beforeEach(() => {
    jest.clearAllMocks();
    pages.reserveRecoveryPage.mockResolvedValue({ id: input.clientPageId, deletedAt: new Date(0) });
    pages.publishRecoveryPage.mockResolvedValue({ id: input.clientPageId });
  });

  it("Создаёт новую страницу и копирует локальный Yjs state только в content", async () => {
    pages.findById.mockResolvedValue({
      id: "deleted",
      notebookId: "notebook-1",
      deletedAt: new Date(),
    });
    notebooks.getOne.mockResolvedValue({ accessRole: "EDITOR" });
    collab.getState.mockResolvedValue(new Uint8Array([0, 0]));
    collab.restore.mockResolvedValue(new Uint8Array([1, 2, 3]));

    await expect(
      service.createCopy("deleted", input, "user-1"),
    ).resolves.toEqual({ id: "new-page" });
    expect(collab.restore).toHaveBeenCalledWith(
      "new-page",
      new Uint8Array([0, 0]),
      new Uint8Array([0, 0]),
      "user-1",
      input.operationId,
    );
  });

  it("Привязывает проверенные вложения к копии и сохраняет ссылку на изображение в её контенте", async () => {
    pages.findById.mockResolvedValue({
      id: "deleted",
      notebookId: "n",
      deletedAt: new Date(),
    });
    notebooks.getOne.mockResolvedValue({ accessRole: "EDITOR" });
    pages.copyAttachments.mockResolvedValue(new Map([["original", "copy"]]));
    collab.restore.mockResolvedValue(new Uint8Array([0, 0]));

    const document = new Doc();
    const image = new XmlElement("notebookImage");
    image.setAttribute("attachmentId", "original");
    image.setAttribute("pageId", "deleted");
    document.getXmlFragment("content").push([image]);
    const state = Buffer.from(encodeStateAsUpdate(document)).toString("base64");

    await service.createCopy("deleted", { ...input, state }, "editor");
    expect(pages.copyAttachments).toHaveBeenCalledWith(
      "deleted",
      input.clientPageId,
      ["original"],
    );
    const restored = new Doc();
    applyUpdate(restored, collab.restore.mock.lastCall![1]);
    const copiedImage = restored.getXmlFragment("content").get(0) as XmlElement;
    expect(copiedImage.getAttribute("attachmentId")).toBe("copy");
    expect(copiedImage.getAttribute("pageId")).toBe(input.clientPageId);
    document.destroy();
    restored.destroy();
  });

  it("Viewer не создаёт recovery copy", async () => {
    pages.findById.mockResolvedValue({
      id: "deleted",
      notebookId: "notebook-1",
    });
    notebooks.getOne.mockResolvedValue({ accessRole: "VIEWER" });

    await expect(
      service.createCopy("deleted", input, "user-1"),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(pages.reserveRecoveryPage).not.toHaveBeenCalled();
  });

  it("Не публикует зарезервированную страницу до успешной записи в collab", async () => {
    pages.findById.mockResolvedValue({ id: "deleted", notebookId: "n", deletedAt: new Date() });
    notebooks.getOne.mockResolvedValue({ accessRole: "EDITOR" });
    collab.restore.mockRejectedValueOnce(new Error("Service unavailable"));

    await expect(service.createCopy("deleted", input, "editor")).rejects.toThrow("Service unavailable");
    expect(pages.reserveRecoveryPage).toHaveBeenCalledWith("n", input, "editor");
    expect(pages.publishRecoveryPage).not.toHaveBeenCalled();
  });
});
