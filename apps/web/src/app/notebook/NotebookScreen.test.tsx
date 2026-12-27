jest.mock("@/widgets/dashboard/ui/PersonalNavigation", () => ({
  PersonalNavigation: () => null,
}));
jest.mock("next-intl", () => ({
  useTranslations: () => (key: string) => `#${key}`,
}));

jest.mock("@/shared/session", () => ({
  useSession: jest.fn(() => ({ user: { id: "user-1" } })),
}));

jest.mock("@/entities/notebook", () => ({
  useGetNotebookQuery: jest.fn(),
}));

jest.mock("@/widgets/notebook-navigation", () => ({
  pageTree: jest.requireActual("@/widgets/notebook-navigation/model/pageTree")
    .pageTree,
  DeletedPages: () => null,
  useNotebookPages: jest.fn(),
  PageSwitcher: ({ currentPage }: { currentPage: { title: string } }) => (
    <div>switcher:{currentPage.title}</div>
  ),
}));

jest.mock("@/widgets/notebook-history", () => ({
  HistoryPanel: ({ children }: { children: React.ReactNode }) => children,
}));

jest.mock("@/features/manage-notebook/NotebookActionDialog", () => ({
  NotebookActionDialog: ({
    exportContent,
  }: {
    exportContent: React.ReactNode;
  }) => <>{exportContent}</>,
}));

jest.mock("@/features/export-notebook", () => ({
  ExportNotebookPdf: ({ pageId }: { pageId: string }) => (
    <button type="button">PDF {pageId}</button>
  ),
}));

jest.mock("@/widgets/notebook-editor", () => ({
  NotebookEditor: ({
    page,
    accessRole,
    canConnect = true,
  }: {
    page: { id: string };
    accessRole: string;
    canConnect?: boolean;
  }) => (
    <div>
      editor:{page.id}:{accessRole}
      <span>connection:{String(canConnect)}</span>
    </div>
  ),
}));

import type { NotebookPage } from "@power-paint/contracts";
import { fireEvent, render, screen } from "@testing-library/react";

import { useSession } from "@/shared/session";

import { useGetNotebookQuery } from "@/entities/notebook";

import { useNotebookPages } from "@/widgets/notebook-navigation";

import { NotebookScreen } from "./NotebookScreen";

const page = { id: "page-1", title: "First" } as NotebookPage;
const refetchNotebook = jest.fn();
const refetchPages = jest.fn();

const notebookResult = {
  data: {
    notebook: { id: "notebook-1", name: "Notebook" },
    accessRole: "OWNER",
  },
  isPending: false,
  isError: false,
  refetch: refetchNotebook,
};

const pagesResult = {
  pages: [page],
  currentPage: page,
  isPending: false,
  isError: false,
  refetch: refetchPages,
  isCreatingPage: false,
  selectPage: jest.fn(),
  createPage: jest.fn(),
};

describe("NotebookScreen", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (useGetNotebookQuery as jest.Mock).mockReturnValue(notebookResult);
    (useNotebookPages as jest.Mock).mockReturnValue(pagesResult);
  });

  test("Показывает общую загрузку тетради и страниц", () => {
    (useGetNotebookQuery as jest.Mock).mockReturnValue({
      ...notebookResult,
      isPending: true,
    });

    render(<NotebookScreen notebookId="notebook-1" />);

    expect(
      screen.getByRole("status", { name: "#loading" }),
    ).toBeInTheDocument();
  });

  test("Гость с правом чтения может открыть экспорт текущей страницы", () => {
    (useSession as jest.Mock).mockReturnValueOnce({ user: null });
    (useGetNotebookQuery as jest.Mock).mockReturnValue({
      ...notebookResult,
      data: { ...notebookResult.data, accessRole: "VIEWER" },
    });
    render(<NotebookScreen notebookId="notebook-1" />);
    fireEvent.click(
      screen.getByRole("button", { name: "#board.share.tabs.share" }),
    );
    expect(
      screen.getByRole("button", { name: "PDF page-1" }),
    ).toBeInTheDocument();
  });

  test("Повторяет оба запроса после ошибки сети", () => {
    (useGetNotebookQuery as jest.Mock).mockReturnValue({
      ...notebookResult,
      data: undefined,
      isError: true,
    });
    (useNotebookPages as jest.Mock).mockReturnValue({
      ...pagesResult,
      isError: true,
    });

    render(<NotebookScreen notebookId="notebook-1" />);
    fireEvent.click(
      screen.getByRole("button", { name: "#errors.unavailable.retry" }),
    );

    expect(refetchNotebook).toHaveBeenCalled();
    expect(refetchPages).toHaveBeenCalled();
  });

  test("Показывает пустое состояние без самодельного редактора", () => {
    (useNotebookPages as jest.Mock).mockReturnValue({
      ...pagesResult,
      pages: [],
      currentPage: undefined,
    });

    render(<NotebookScreen notebookId="notebook-1" />);

    expect(
      screen.getByText("#notebook.page.emptyNotebook"),
    ).toBeInTheDocument();
    expect(screen.queryByText(/editor:/)).not.toBeInTheDocument();
  });

  test("Viewer не видит создание в пустом состоянии", () => {
    (useGetNotebookQuery as jest.Mock).mockReturnValue({
      ...notebookResult,
      data: { ...notebookResult.data, accessRole: "VIEWER" },
    });
    (useNotebookPages as jest.Mock).mockReturnValue({
      ...pagesResult,
      pages: [],
      currentPage: undefined,
    });

    render(<NotebookScreen notebookId="notebook-1" />);

    expect(
      screen.queryByRole("button", { name: "#notebook.page.createFirst" }),
    ).not.toBeInTheDocument();
  });

  test("Гость с public_edit может редактировать содержимое, но не создавать страницы", () => {
    (useSession as jest.Mock).mockReturnValueOnce({ user: null });
    (useGetNotebookQuery as jest.Mock).mockReturnValue({
      ...notebookResult,
      data: { ...notebookResult.data, accessRole: "EDITOR" },
    });
    (useNotebookPages as jest.Mock).mockReturnValue({
      ...pagesResult,
      pages: [],
      currentPage: undefined,
    });
    render(<NotebookScreen notebookId="notebook-1" />);
    expect(
      screen.queryByRole("button", { name: "#notebook.page.createFirst" }),
    ).toBeNull();
  });

  test("Сообщает об ошибке создания и оставляет кнопку повтора", async () => {
    const createPage = jest.fn().mockRejectedValue(new Error("offline"));
    (useNotebookPages as jest.Mock).mockReturnValue({
      ...pagesResult,
      pages: [],
      currentPage: undefined,
      createPage,
    });

    render(<NotebookScreen notebookId="notebook-1" />);
    fireEvent.click(
      screen.getByRole("button", { name: "#notebook.page.createFirst" }),
    );

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "#errors.unknown_error",
    );
    expect(
      screen.getByRole("button", { name: "#notebook.page.createFirst" }),
    ).toBeEnabled();
  });

  test("Передаёт выбранную страницу и права в editor boundary", () => {
    render(<NotebookScreen notebookId="notebook-1" />);

    expect(screen.getByText("switcher:First")).toBeInTheDocument();
    expect(screen.getByText("editor:page-1:OWNER")).toBeInTheDocument();
  });

  test("Оставляет новую страницу локальной до подтверждения создания", () => {
    (useNotebookPages as jest.Mock).mockReturnValue({
      ...pagesResult,
      isCurrentPageAcknowledged: false,
    });

    render(<NotebookScreen notebookId="notebook-1" />);

    expect(screen.getByText("connection:false")).toBeInTheDocument();
  });
});
