jest.mock("next-intl", () => ({
  useTranslations: () => (key: string) => `#${key}`,
}));

jest.mock("@/entities/notebook-page/model/queries", () => ({
  useAttachmentUrlQuery: jest.fn(),
}));

import { fireEvent, render, screen, waitFor } from "@testing-library/react";

import { useAttachmentUrlQuery } from "@/entities/notebook-page/model/queries";

import { AttachmentView } from "./AttachmentView";

describe("AttachmentView component", () => {
  test("Обновляет подпись файла в момент скачивания", async () => {
    const refetch = jest.fn().mockResolvedValue({
      isSuccess: true,
      data: { url: "https://signed.example/fresh" },
    });
    const click = jest.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
    (useAttachmentUrlQuery as jest.Mock).mockReturnValue({
      data: { url: "https://signed.example/old" },
      refetch,
    });
    try {
      render(<AttachmentView kind="file" attachmentId="file-1" pageId="page-1" name="Document" />);
      fireEvent.click(screen.getByRole("link", { name: "Document" }));
      await waitFor(() => expect(click).toHaveBeenCalledTimes(1));
      expect(refetch).toHaveBeenCalledTimes(1);
      expect((click.mock.contexts[0] as HTMLAnchorElement).href).toBe("https://signed.example/fresh");
    } finally {
      click.mockRestore();
    }
  });
  test("Показывает изображение только по свежему signed URL", () => {
    (useAttachmentUrlQuery as jest.Mock).mockReturnValue({
      data: { url: "https://signed.example/image" },
      isPending: false,
      isError: false,
    });

    render(
      <AttachmentView
        kind="image"
        attachmentId="image-1"
        pageId="page-1"
        name="Preview"
      />,
    );

    expect(screen.getByRole("img", { name: "Preview" })).toHaveAttribute(
      "src",
      "https://signed.example/image",
    );
  });

  test("Выдаёт файл по ссылке и позволяет повторить ошибку", () => {
    const refetch = jest.fn();
    (useAttachmentUrlQuery as jest.Mock).mockReturnValueOnce({
      data: { url: "https://signed.example/file" },
      isPending: false,
      isError: false,
    });
    const { rerender } = render(
      <AttachmentView
        kind="file"
        attachmentId="file-1"
        pageId="page-1"
        name="Document"
      />,
    );
    expect(screen.getByRole("link", { name: "Document" })).toHaveAttribute(
      "href",
      "https://signed.example/file",
    );

    (useAttachmentUrlQuery as jest.Mock).mockReturnValue({
      isError: true,
      isPending: false,
      refetch,
    });
    rerender(
      <AttachmentView
        kind="file"
        attachmentId="file-1"
        pageId="page-1"
        name="Document"
      />,
    );
    fireEvent.click(
      screen.getByRole("button", { name: "#errors.unavailable.retry" }),
    );
    expect(refetch).toHaveBeenCalled();
  });
});
