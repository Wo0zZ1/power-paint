jest.mock("next-intl", () => ({
  useTranslations: () => (key: string) => `#${key}`,
}));

jest.mock("./BlockActions", () => ({
  BlockActions: () => null,
}));

jest.mock(
  "@/features/upload-notebook-file/model/useUploadNotebookFile",
  () => ({
    useUploadNotebookFile: jest.fn(),
  }),
);

import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { Editor } from "@tiptap/core";

import { useUploadNotebookFile } from "@/features/upload-notebook-file/model/useUploadNotebookFile";

import { BlockInsertMenu } from "./BlockInsertMenu";

describe("BlockInsertMenu component", () => {
  test("Загружает изображение и вставляет atom-узел по attachmentId", async () => {
    const upload = jest.fn().mockResolvedValue({
      attachment: { id: "image-1", mimeType: "image/png", name: "preview.png" },
      url: "signed",
    });
    (useUploadNotebookFile as jest.Mock).mockReturnValue({
      upload,
      retry: jest.fn(),
      isUploading: false,
      error: false,
    });
    const run = jest.fn();
    const insertContent = jest.fn(() => ({ run }));
    const editor = {
      chain: () => ({ insertContent }),
      view: { focus: jest.fn() },
    } as unknown as Editor;
    const file = new File(["image"], "preview.png", { type: "image/png" });

    render(
      <BlockInsertMenu
        editor={editor}
        pageId="page-1"
        open
        setOpen={jest.fn()}
        top={0}
      />,
    );
    fireEvent.click(screen.getByRole("menuitem", { name: "#image" }));
    fireEvent.change(screen.getByLabelText("#uploadInput"), {
      target: { files: [file] },
    });

    await waitFor(() => {
      expect(upload).toHaveBeenCalledWith(file);
      expect(insertContent).toHaveBeenCalledWith({
        type: "notebookImage",
        attrs: {
          attachmentId: "image-1",
          pageId: "page-1",
          name: "preview.png",
        },
      });
      expect(run).toHaveBeenCalled();
    });
  });
});
