import { ForbiddenException, PayloadTooLargeException } from "@nestjs/common";
import * as Y from "yjs";

import { ExportService } from "./export.service";

jest.mock("../config", () => ({ CONFIG: {} }));

function state(text: string, withImage = false) {
  const doc = new Y.Doc();
  const paragraph = new Y.XmlElement("paragraph");
  const leaf = new Y.XmlText();
  leaf.insert(0, text, { bold: {} });
  paragraph.insert(0, [leaf]);
  doc.getXmlFragment("content").insert(0, [paragraph]);
  if (withImage) {
    const image = new Y.XmlElement("notebookImage");
    image.setAttribute("pageId", "ignored-other-page");
    image.setAttribute("attachmentId", "image");
    doc.getXmlFragment("content").insert(1, [image]);
  }
  doc.getMap("comments").set("message", "private discussion");
  const update = Y.encodeStateAsUpdate(doc);
  doc.destroy();
  return update;
}

const page = { id: "p", title: "Лист", notebookId: "n" };
const pages = { getOne: jest.fn(), list: jest.fn() };
const books = { getOne: jest.fn() };
const collab = { getState: jest.fn() };
const attachments = { getSignedUrl: jest.fn() };
const pdf = { render: jest.fn() };
let service: ExportService;

beforeEach(() => {
  jest.resetAllMocks();
  books.getOne.mockResolvedValue({
    notebook: { name: "Тетрадь" },
    accessRole: "VIEWER",
  });
  pages.getOne.mockResolvedValue({ page, accessRole: "VIEWER" });
  pages.list.mockResolvedValue([page, { ...page, id: "q", title: "Глава" }]);
  pdf.render.mockResolvedValue(Buffer.from("pdf"));
  service = new ExportService(
    pages as never,
    books as never,
    collab as never,
    attachments as never,
    pdf as never,
  );
});
it("проверяет доступ до чтения содержимого и генерации PDF", async () => {
  pages.getOne.mockRejectedValue(new ForbiddenException());
  await expect(service.page("p", "other")).rejects.toBeInstanceOf(
    ForbiddenException,
  );
  expect(collab.getState).not.toHaveBeenCalled();
  expect(pdf.render).not.toHaveBeenCalled();
});
it("экспортирует гостю свежий текст и форматирование без комментариев; экранирует разметку", async () => {
  collab.getState.mockResolvedValue(state("Живой <текст>"));
  await service.page("p");
  expect(pages.getOne).toHaveBeenCalledWith("p", undefined);
  expect(collab.getState).toHaveBeenCalledWith("p");
  const html = pdf.render.mock.calls[0][0];
  expect(html).toContain("<strong>Живой &lt;текст&gt;</strong>");
  expect(html).not.toContain("private discussion");
});
it("передает страницы по порядку и отделяет каждый лист", async () => {
  collab.getState.mockResolvedValue(state("Текст"));
  await service.notebook("n", "member");
  expect(collab.getState.mock.calls).toEqual([["p"], ["q"]]);
  expect(pdf.render.mock.calls[0][0]).toMatch(
    /<section[^>]*>.*Лист.*<\/section>.*<section[^>]*>.*Глава/s,
  );
});
it("ограничивает число страниц до чтения Yjs", async () => {
  pages.list.mockResolvedValue(Array(101).fill(page));
  await expect(service.notebook("n")).rejects.toBeInstanceOf(
    PayloadTooLargeException,
  );
  expect(collab.getState).not.toHaveBeenCalled();
});
it("запрашивает свежую подпись для текущей страницы и передает права пользователя", async () => {
  collab.getState.mockResolvedValue(state("", true));
  attachments.getSignedUrl.mockRejectedValue(new ForbiddenException());
  await expect(service.page("p", "reader")).rejects.toBeInstanceOf(
    ForbiddenException,
  );
  expect(attachments.getSignedUrl).toHaveBeenCalledWith("p", "image", "reader");
  expect(pdf.render).not.toHaveBeenCalled();
});

it.each(["image/avif", "image/svg+xml"])(
  "Встраивает в PDF разрешённое изображение %s",
  async (mime) => {
    collab.getState.mockResolvedValue(state("", true));
    attachments.getSignedUrl.mockResolvedValue({
      url: "https://files.example.test/image",
    });
    const download = jest
      .spyOn(global, "fetch")
      .mockResolvedValueOnce(
        new Response("image", { headers: { "content-type": mime } }),
      );
    try {
      await service.page("p", "reader");
      expect(pdf.render.mock.calls[0][0]).toContain(`data:${mime};base64,`);
    } finally {
      download.mockRestore();
    }
  },
);
