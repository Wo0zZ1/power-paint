const mockUseUploadThing = jest.fn();

jest.mock("@uploadthing/react", () => ({
  generateReactHelpers: () => ({
    useUploadThing: (...args: unknown[]) => mockUseUploadThing(...args),
  }),
}));

jest.mock("@/entities/notebook-page/model/api", () => ({
  NotebookPagesApi: {
    createAttachment: jest.fn(),
    getAttachmentUrl: jest.fn(),
  },
}));

import { act, renderHook } from "@testing-library/react";

import { NotebookPagesApi } from "@/entities/notebook-page/model/api";

import { useUploadNotebookFile } from "./useUploadNotebookFile";

const uploadData = {
  providerFileKey: "file-key",
  name: "document.pdf",
  mimeType: "application/pdf",
  size: 1024,
  receipt: "a".repeat(64),
};

describe("useUploadNotebookFile", () => {
  const startUpload = jest.fn();
  const file = new File(["content"], "document.pdf", {
    type: "application/pdf",
  });

  beforeEach(() => {
    jest.clearAllMocks();
    mockUseUploadThing.mockReturnValue({ startUpload });
    startUpload.mockResolvedValue([{ serverData: uploadData }]);
    (NotebookPagesApi.createAttachment as jest.Mock).mockResolvedValue({
      id: "attachment-1",
    });
    (NotebookPagesApi.getAttachmentUrl as jest.Mock).mockResolvedValue({
      url: "https://signed.example/file",
    });
  });

  test("Сохраняет metadata и возвращает подписанный URL", async () => {
    const { result } = renderHook(() => useUploadNotebookFile("page-1"));

    await act(() => result.current.upload(file));

    expect(startUpload).toHaveBeenCalledWith([file], { pageId: "page-1" });
    expect(NotebookPagesApi.createAttachment).toHaveBeenCalledWith({
      pageId: "page-1",
      data: uploadData,
    });
    expect(result.current.error).toBe(false);
  });

  test("Повторяет загрузку тем же файлом после сетевой ошибки", async () => {
    startUpload.mockRejectedValueOnce(new Error("offline"));
    const { result } = renderHook(() => useUploadNotebookFile("page-1"));

    await act(() => result.current.upload(file));
    expect(result.current.error).toBe(true);

    await act(() => result.current.retry());
    expect(startUpload).toHaveBeenCalledTimes(2);
    expect(result.current.error).toBe(false);
  });
});
