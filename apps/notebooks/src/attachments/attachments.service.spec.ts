import {createHmac} from "node:crypto";
import { ForbiddenException, NotFoundException } from "@nestjs/common";
import {attachmentReceiptPayload} from "@power-paint/contracts";

import { AttachmentsService } from "./attachments.service";

describe("AttachmentsService", () => {
  const pages = { getOne: jest.fn() };
  const repository = { create: jest.fn(), findById: jest.fn() };
  const storage = { generateSignedUrl: jest.fn() };
  const service = new AttachmentsService(
    repository as never,
    pages as never,
    storage as never,
  );
  const file = {
    providerFileKey: "file-key",
    name: "document.pdf",
    mimeType: "application/pdf",
    size: 1024,
  };
  const secret = "test-upload-receipt-secret";
  const input = {...file, receipt: createHmac("sha256", secret).update(attachmentReceiptPayload("page-1","user-1",file)).digest("hex")};
  beforeAll(() => { process.env.UPLOADTHING_TOKEN = secret; });
  afterAll(() => { delete process.env.UPLOADTHING_TOKEN; });

  beforeEach(() => jest.clearAllMocks());

  it("Отклоняет неподтверждённые данные загрузки до записи", async () => {
    pages.getOne.mockResolvedValue({accessRole: "EDITOR"});
    await expect(service.create("page-1", "user-1", {...input, receipt: "0".repeat(64)})).rejects.toBeInstanceOf(ForbiddenException);
    expect(repository.create).not.toHaveBeenCalled();
  });

  it("Старая неподтверждённая запись недоступна для скачивания и PDF", async () => {
    repository.findById.mockResolvedValue({ pageId: "page-1", providerFileKey: "unverified", verified: false });
    pages.getOne.mockResolvedValue({accessRole: "VIEWER"});
    await expect(service.getSignedUrl("page-1", "old")).rejects.toBeInstanceOf(NotFoundException);
    expect(storage.generateSignedUrl).not.toHaveBeenCalled();
  });

  it("Разрешает авторизованному editor сохранить metadata вложения", async () => {
    pages.getOne.mockResolvedValue({
      page: { id: "page-1" },
      accessRole: "EDITOR",
    });
    repository.create.mockResolvedValue({ id: "attachment-1" });

    await expect(service.create("page-1", "user-1", input)).resolves.toEqual({
      id: "attachment-1",
    });
    expect(repository.create).toHaveBeenCalledWith("page-1", "user-1", file);
  });

  it.each([
    ["page-2", "user-1", input], ["page-1", "user-2", input],
    ["page-1", "user-1", {...input, name:"other"}],
    ["page-1", "user-1", {...input, size: 5}],
    ["page-1", "user-1", {...input, mimeType:"text/plain"}],
    ["page-1", "user-1", {...input, providerFileKey:"other"}],
  ] as const)("Связывает подтверждение с местом загрузки, автором и свойствами файла (%#)", async (pageId, userId, data) => {
    pages.getOne.mockResolvedValue({accessRole: "EDITOR"});
    await expect(service.create(pageId,userId,data)).rejects.toBeInstanceOf(ForbiddenException);
    expect(repository.create).not.toHaveBeenCalled();
  });

  it("Запрещает viewer создавать вложение", async () => {
    pages.getOne.mockResolvedValue({
      page: { id: "page-1" },
      accessRole: "VIEWER",
    });

    await expect(
      service.create("page-1", "user-1", input),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(repository.create).not.toHaveBeenCalled();
  });

  it("Выдаёт public viewer подписанный URL без постоянной публичной ссылки", async () => {
    repository.findById.mockResolvedValue({
      id: "attachment-1",
      verified: true,
      pageId: "page-1",
      providerFileKey: "file-key",
    });
    pages.getOne.mockResolvedValue({
      page: { id: "page-1" },
      accessRole: "VIEWER",
    });
    storage.generateSignedUrl.mockResolvedValue("https://signed.example/file");

    await expect(
      service.getSignedUrl("page-1", "attachment-1"),
    ).resolves.toEqual({ url: "https://signed.example/file" });
    expect(storage.generateSignedUrl).toHaveBeenCalledWith("file-key");
  });

  it("Не раскрывает provider key при отсутствии доступа", async () => {
    repository.findById.mockResolvedValue({
      id: "attachment-1",
      verified: true,
      pageId: "page-1",
      providerFileKey: "file-key",
    });
    pages.getOne.mockRejectedValue(new NotFoundException());

    await expect(
      service.getSignedUrl("page-1", "attachment-1", "user-1"),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(storage.generateSignedUrl).not.toHaveBeenCalled();
  });

  it("Не выдаёт вложение по чужому pageId", async () => {
    repository.findById.mockResolvedValue({
      id: "attachment-1",
      verified: true,
      pageId: "page-2",
      providerFileKey: "file-key",
    });

    await expect(
      service.getSignedUrl("page-1", "attachment-1"),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(pages.getOne).not.toHaveBeenCalled();
  });
});
