import type { NotebookPage } from "@power-paint/contracts";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";

import { renameOfflineNotebookPage } from "@/entities/notebook-page/model/offline/offlineActions";

import { PageSettings } from "./PageSettings";
const mockRename = jest.fn();
const mockOnline = jest.fn(() => true);
jest.mock("next-intl", () => ({ useTranslations: () => (key: string) => key }));
jest.mock("@/shared/lib/hooks", () => ({
  useOnlineStatus: () => mockOnline(),
}));
jest.mock("@/entities/notebook-page/model/offline/offlineActions", () => ({
  renameOfflineNotebookPage: jest.fn(),
  reorderOfflineNotebookPages: jest.fn(),
}));
jest.mock("@/entities/notebook-page", () => ({
  useUpdateNotebookPageMutation: () => ({ mutateAsync: mockRename }),
  useReorderNotebookPagesMutation: () => ({}),
  useDeleteNotebookPageMutation: () => ({}),
}));
beforeEach(() => {
  mockRename.mockClear();
  mockOnline.mockReturnValue(true);
});

test("Офлайн rename идёт в outbox, а удаление отключено", async () => {
  mockOnline.mockReturnValue(false);
  const page = { id: "p", notebookId: "n", revision: 4, title: "A" } as NotebookPage;
  render(<PageSettings page={page} pages={[page]} actorId="alice" onClose={jest.fn()} />);

  fireEvent.change(screen.getByRole("textbox", { name: "notebook.editor.pageTitle" }), {
    target: { value: "Offline" },
  });
  fireEvent.click(screen.getByRole("button", { name: "notebook.editor.apply" }));

  await waitFor(() => expect(renameOfflineNotebookPage).toHaveBeenCalledWith({ page, title: "Offline", actorId: "alice" }));
  expect(mockRename).not.toHaveBeenCalled();
  expect(screen.getByRole("button", { name: "notebook.page.delete" })).toBeDisabled();
});

test("Сохраняет название с текущей ревизией выбранной страницы", async () => {
  const page = {
    id: "p",
    notebookId: "n",
    revision: 4,
    title: "A",
  } as NotebookPage;
  const close = jest.fn();
  render(<PageSettings page={page} pages={[page]} onClose={close} />);
  fireEvent.change(
    screen.getByRole("textbox", { name: "notebook.editor.pageTitle" }),
    { target: { value: "B" } },
  );
  fireEvent.click(
    screen.getByRole("button", { name: "notebook.editor.apply" }),
  );
  await waitFor(() => expect(close).toHaveBeenCalled());
  expect(mockRename).toHaveBeenCalledWith({
    pageId: "p",
    data: { title: "B", expectedRevision: 4, operationId: expect.any(String) },
  });
});
