import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";

import { ExportNotebookPdf } from "./ExportNotebookPdf";

jest.mock("next-intl", () => ({ useTranslations: () => (key: string) => key }));
jest.mock("@/shared/api", () => ({
  GET_BASE_API_URL: () => "/api",
  fetchInitWithCookies: () => ({ credentials: "include" }),
}));

const props = { notebookId: "n", pageId: "p", online: true };

it("отключает экспорт без сети и объясняет причину", () => {
  render(<ExportNotebookPdf {...props} online={false} />);
  expect(screen.getByRole("button", { name: "page" })).toBeDisabled();
  expect(screen.getByRole("button", { name: "notebook" })).toBeDisabled();
  expect(screen.getByText("offline")).toBeVisible();
});

it("показывает ошибку размера и позволяет повторить экспорт", async () => {
  global.fetch = jest.fn().mockResolvedValue({ ok: false, status: 413 });
  render(<ExportNotebookPdf {...props} />);
  fireEvent.click(screen.getByRole("button", { name: "page" }));
  await waitFor(() =>
    expect(screen.getByRole("alert")).toHaveTextContent("limit"),
  );
  expect(global.fetch).toHaveBeenCalledWith(
    "/api/notebook-pages/p/export",
    expect.objectContaining({ credentials: "include" }),
  );
  expect(screen.getByRole("button", { name: "page" })).toBeEnabled();
});

it.each([401, 403, 500])(
  "показывает общую ошибку при HTTP %s и разрешает повторить экспорт",
  async (status) => {
    global.fetch = jest.fn().mockResolvedValue({ ok: false, status });
    render(<ExportNotebookPdf {...props} />);

    fireEvent.click(screen.getByRole("button", { name: "page" }));

    await waitFor(() =>
      expect(screen.getByRole("alert")).toHaveTextContent("failed"),
    );
    expect(screen.getByRole("button", { name: "page" })).toBeEnabled();
  },
);

it("показывает общую ошибку сети и разрешает повторить экспорт", async () => {
  global.fetch = jest.fn().mockRejectedValue(new TypeError("Failed to fetch"));
  render(<ExportNotebookPdf {...props} />);

  fireEvent.click(screen.getByRole("button", { name: "page" }));

  await waitFor(() =>
    expect(screen.getByRole("alert")).toHaveTextContent("failed"),
  );
  expect(screen.getByRole("button", { name: "page" })).toBeEnabled();
});

it("блокирует повторные запросы во время экспорта и снимает блокировку после ответа", async () => {
  let finish!: (value: { ok: boolean; status: number }) => void;
  const request = new Promise<{ ok: boolean; status: number }>((resolve) => {
    finish = resolve;
  });
  global.fetch = jest.fn().mockReturnValue(request);
  render(<ExportNotebookPdf {...props} />);
  const pageButton = screen.getByRole("button", { name: "page" });
  const notebookButton = screen.getByRole("button", { name: "notebook" });

  fireEvent.click(pageButton);
  fireEvent.click(pageButton);
  fireEvent.click(notebookButton);

  expect(global.fetch).toHaveBeenCalledTimes(1);
  expect(pageButton).toBeDisabled();
  expect(notebookButton).toBeDisabled();

  await act(async () => {
    finish({ ok: false, status: 413 });
    await request;
  });

  expect(screen.getByRole("alert")).toHaveTextContent("limit");
  expect(pageButton).toBeEnabled();
  expect(notebookButton).toBeEnabled();
});
