jest.mock("next-intl", () => ({
  useTranslations: () => (key: string) => `#${key}`,
}));

const mockUpdateOne = jest.fn();
const mockReorder = jest.fn();
jest.mock("@/entities/notebook-page/model/api", () => ({
  NotebookPagesApi: {
    updateOne: (...args: unknown[]) => mockUpdateOne(...args),
    reorder: (...args: unknown[]) => mockReorder(...args),
    getAll: jest.fn(),
  },
}));

import type { NotebookPage } from "@power-paint/contracts";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import type { ReactNode } from "react";

import { PageSwitcher } from "./PageSwitcher";

const pages = [
  { id: "page-1", title: "First", parentId: null, position: 1, revision: 1 },
  { id: "page-2", title: "Second", parentId: null, position: 2, revision: 1 },
] as unknown as NotebookPage[];

function renderSwitcher(ui: React.ReactElement) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  return render(ui, { wrapper });
}

describe("PageSwitcher component", () => {
  test("Стрелки переводят фокус между страницами без выбора", () => {
    const change = jest.fn();
    renderSwitcher(
      <PageSwitcher
        pages={pages}
        currentPage={pages[0]}
        accessRole="VIEWER"
        onPageChange={change}
        onCreatePage={jest.fn()}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "First" }));
    const list = within(
      screen.getByRole("group", { name: "#notebook.page.list" }),
    );
    fireEvent.keyDown(list.getByRole("button", { name: "First" }), {
      key: "ArrowDown",
    });
    expect(list.getByRole("button", { name: "Second" })).toHaveFocus();
    expect(change).not.toHaveBeenCalled();
  });
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test("Переключает плоские страницы через пилюлю", async () => {
    const onPageChange = jest.fn();

    renderSwitcher(
      <PageSwitcher
        pages={pages}
        currentPage={pages[0]}
        accessRole="OWNER"
        onPageChange={onPageChange}
        onCreatePage={jest.fn()}
        onSettings={jest.fn()}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: /First/ }));
    fireEvent.click(await screen.findByRole("button", { name: "Second" }));

    expect(onPageChange).toHaveBeenCalledWith(pages[1]);
  });

  test("Скрывает создание и настройки страниц для viewer", async () => {
    renderSwitcher(
      <PageSwitcher
        pages={pages}
        currentPage={pages[0]}
        accessRole="VIEWER"
        onPageChange={jest.fn()}
        onCreatePage={jest.fn()}
        onSettings={jest.fn()}
      />,
    );

    expect(
      screen.queryByRole("button", { name: "#notebook.page.settings" }),
    ).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /First/ }));
    await screen.findByRole("button", { name: "Second" });

    expect(
      screen.queryByRole("button", { name: "#notebook.page.create" }),
    ).not.toBeInTheDocument();
  });

  test("Для просмотра открывает разделы после закрытия списка страниц", () => {
    jest.useFakeTimers();
    try {
      const onOpenOutline = jest.fn();
      renderSwitcher(
        <PageSwitcher
          pages={pages}
          currentPage={pages[0]}
          accessRole="VIEWER"
          onPageChange={jest.fn()}
          onCreatePage={jest.fn()}
          onOpenOutline={onOpenOutline}
        />,
      );

      const trigger = screen.getByRole("button", { name: "First" });
      fireEvent.click(trigger);
      fireEvent.click(
        screen.getByRole("button", { name: "#notebook.editor.outline" }),
      );
      expect(trigger).toHaveAttribute("aria-expanded", "false");
      expect(onOpenOutline).not.toHaveBeenCalled();
      act(() => jest.runOnlyPendingTimers());
      expect(onOpenOutline).toHaveBeenCalledTimes(1);
      expect(onOpenOutline.mock.calls[0][0] === trigger).toBe(true);
    } finally {
      jest.useRealTimers();
    }
  });
});

describe("PageSwitcher drag-and-drop страниц", () => {
  const treePages = [
    {
      id: "p-root",
      title: "Root",
      notebookId: "nb-1",
      parentId: null,
      position: 1,
      revision: 1,
    },
    {
      id: "p-child",
      title: "Child",
      notebookId: "nb-1",
      parentId: "p-root",
      position: 2,
      revision: 1,
    },
  ] as unknown as NotebookPage[];

  beforeEach(() => {
    jest.clearAllMocks();
    Object.defineProperty(navigator, "onLine", {
      value: true,
      configurable: true,
    });
    mockUpdateOne.mockResolvedValue({
      ...treePages[1],
      parentId: null,
      revision: 2,
    });
    mockReorder.mockResolvedValue(treePages);
  });

  async function openList(currentPage: NotebookPage) {
    fireEvent.click(
      screen.getByRole("button", {
        name: currentPage.title ?? "",
      }),
    );
    return screen.findByRole("group", { name: "#notebook.page.list" });
  }

  const rowOf = (group: HTMLElement, title: string) =>
    within(group)
      .getByRole("button", { name: title })
      .closest("[data-page-id]")!;

  const fireDrag = (
    target: Element,
    type: string,
    clientY: number,
    id: string,
  ) => {
    const event = new Event(type, { bubbles: true, cancelable: true });
    Object.defineProperties(event, {
      clientY: { value: clientY },
      dataTransfer: {
        value: {
          setData: jest.fn(),
          getData: () => id,
          effectAllowed: "move",
          dropEffect: "move",
        },
      },
    });
    return fireEvent(target, event);
  };

  function mockRect(element: Element, top: number, height: number) {
    jest.spyOn(element, "getBoundingClientRect").mockReturnValue({
      x: 0,
      y: top,
      top,
      left: 0,
      width: 200,
      height,
      right: 200,
      bottom: top + height,
      toJSON: () => ({}),
    } as DOMRect);
  }

  test("viewer не получает draggable-строк, редактор получает", async () => {
    const viewer = renderSwitcher(
      <PageSwitcher
        pages={treePages}
        currentPage={treePages[0]}
        accessRole="VIEWER"
        actorId="user-1"
        onPageChange={jest.fn()}
        onCreatePage={jest.fn()}
      />,
    );
    const viewerGroup = await openList(treePages[0]);
    expect(rowOf(viewerGroup, "Child")).toHaveAttribute("draggable", "false");
    viewer.unmount();

    renderSwitcher(
      <PageSwitcher
        pages={treePages}
        currentPage={treePages[0]}
        accessRole="EDITOR"
        actorId="user-1"
        onPageChange={jest.fn()}
        onCreatePage={jest.fn()}
      />,
    );
    const editorGroup = await openList(treePages[0]);
    expect(rowOf(editorGroup, "Child")).toHaveAttribute("draggable", "true");
  });

  test("перетаскивание ребёнка выше родителя снимает родителя и сохраняет порядок", async () => {
    renderSwitcher(
      <PageSwitcher
        pages={treePages}
        currentPage={treePages[1]}
        accessRole="EDITOR"
        actorId="user-1"
        onPageChange={jest.fn()}
        onCreatePage={jest.fn()}
      />,
    );
    const group = await openList(treePages[1]);
    const rootRow = rowOf(group, "Root");
    const childRow = rowOf(group, "Child");
    mockRect(rootRow, 100, 40);

    fireDrag(childRow, "dragstart", 120, "p-child");
    const allowed = fireDrag(rootRow, "dragover", 104, "p-child");

    expect(allowed).toBe(false);
    expect(rootRow).toHaveAttribute("data-drop-placement", "before");

    fireDrag(rootRow, "drop", 104, "p-child");

    await waitFor(() => expect(mockReorder).toHaveBeenCalledTimes(1));
    expect(mockUpdateOne).toHaveBeenCalledTimes(1);
    expect(mockUpdateOne.mock.calls[0][0]).toEqual({
      pageId: "p-child",
      data: expect.objectContaining({ parentId: null }),
    });
    expect(mockUpdateOne.mock.calls[0][0].data).not.toHaveProperty("title");
    expect(rootRow).not.toHaveAttribute("data-drop-placement");
  });

  test("перетаскивание корневого соседа меняет только порядок без смены родителя", async () => {
    const roots = [
      treePages[0],
      { ...treePages[1], parentId: null, position: 2 },
    ] as NotebookPage[];
    renderSwitcher(
      <PageSwitcher
        pages={roots}
        currentPage={roots[1]}
        accessRole="EDITOR"
        actorId="user-1"
        onPageChange={jest.fn()}
        onCreatePage={jest.fn()}
      />,
    );
    const group = await openList(roots[1]);
    const rootRow = rowOf(group, "Root");
    const siblingRow = rowOf(group, "Child");
    mockRect(rootRow, 100, 40);

    fireDrag(siblingRow, "dragstart", 120, roots[1].id);
    fireDrag(rootRow, "dragover", 104, roots[1].id);
    fireDrag(rootRow, "drop", 104, roots[1].id);

    await waitFor(() => expect(mockReorder).toHaveBeenCalledTimes(1));
    expect(mockUpdateOne).not.toHaveBeenCalled();
  });

  test("цикл внутрь собственного потомка не даёт индикатора и не вызывает API", async () => {
    renderSwitcher(
      <PageSwitcher
        pages={treePages}
        currentPage={treePages[0]}
        accessRole="EDITOR"
        actorId="user-1"
        onPageChange={jest.fn()}
        onCreatePage={jest.fn()}
      />,
    );
    const group = await openList(treePages[0]);
    const rootRow = rowOf(group, "Root");
    const childRow = rowOf(group, "Child");
    mockRect(childRow, 100, 40);

    fireDrag(rootRow, "dragstart", 120, "p-root");
    const notPrevented = fireDrag(childRow, "dragover", 120, "p-root");

    expect(notPrevented).toBe(true);
    expect(childRow).not.toHaveAttribute("data-drop-placement");

    fireDrag(childRow, "drop", 120, "p-root");
    fireEvent.dragEnd(rootRow);
    expect(mockUpdateOne).not.toHaveBeenCalled();
    expect(mockReorder).not.toHaveBeenCalled();
  });
});
