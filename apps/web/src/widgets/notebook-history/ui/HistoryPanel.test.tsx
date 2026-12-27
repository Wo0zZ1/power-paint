jest.mock("next-intl", () => ({
  useTranslations: () => (key: string) => `#${key}`,
}));

jest.mock("@/shared/lib/hooks", () => ({
  useWindowSize: jest.fn(() => ({ width: 1280, height: 900 })),
}));

jest.mock("@/entities/notebook-page/model/queries", () => ({
  usePageVersionsQuery: jest.fn(),
  usePageVersionPreviewQuery: jest.fn(),
}));

jest.mock("@/entities/notebook-page/model/mutations", () => ({
  useCreateNotebookVersionMutation: jest.fn(),
}));

jest.mock("@/features/restore-notebook-version", () => ({
  useRestoreNotebookVersion: jest.fn(),
}));

import { act, fireEvent, render, screen } from "@testing-library/react";

import { useWindowSize } from "@/shared/lib/hooks";

import { useCreateNotebookVersionMutation } from "@/entities/notebook-page/model/mutations";
import {
  usePageVersionPreviewQuery,
  usePageVersionsQuery,
} from "@/entities/notebook-page/model/queries";

import { useRestoreNotebookVersion } from "@/features/restore-notebook-version";


import { HistoryPanel } from "./HistoryPanel";

const version = {
  id: "v1",
  pageId: "page-1",
  type: "automatic",
  name: null,
  createdBy: "system",
  createdAt: 1,
};

const renderPanel = (canEdit = true, online = true) =>
  render(
    <HistoryPanel
      open
      onOpenChange={jest.fn()}
      pageId="page-1"
      revision={3}
      currentText="new"
      canEdit={canEdit}
      online={online}
    />,
  );

describe("HistoryPanel component", () => {
  const restore = jest.fn();
  const mutateAsync = jest.fn();

  beforeEach(() => {
    jest.clearAllMocks();
    (usePageVersionsQuery as jest.Mock).mockReturnValue({
      data: [version],
      isPending: false,
      isError: false,
      refetch: jest.fn(),
    });
    (usePageVersionPreviewQuery as jest.Mock).mockReturnValue({
      data: { version, text: "old" },
      isPending: false,
      isError: false,
    });
    (useCreateNotebookVersionMutation as jest.Mock).mockReturnValue({
      mutateAsync,
      isPending: false,
    });
    (useRestoreNotebookVersion as jest.Mock).mockReturnValue({
      restore,
      error: null,
      isPending: false,
    });
  });

  test("Показывает text diff и восстанавливает выбранную версию", () => {
    renderPanel();

    fireEvent.click(screen.getByRole("radio", { name: /#automaticVersion/ }));
    expect(screen.getByText("old")).toBeInTheDocument();
    expect(screen.getByText("new")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "#restoreVersion" }));
    expect(restore).toHaveBeenCalled();
  });

  test("Viewer не может восстановить, а offline editor видит причину", () => {
    const { unmount } = renderPanel(false);
    fireEvent.click(screen.getByRole("radio", { name: /#automaticVersion/ }));
    expect(
      screen.queryByRole("button", { name: "#restoreVersion" }),
    ).not.toBeInTheDocument();
    unmount();

    renderPanel(true, false);
    fireEvent.click(screen.getByRole("radio", { name: /#automaticVersion/ }));
    expect(
      screen.getByRole("button", { name: "#restoreVersion" }),
    ).toBeDisabled();
    expect(screen.getByText("#offlineHistory")).toBeInTheDocument();
  });

  test("Создаёт named version и открывает mobile Dialog", async () => {
    (useWindowSize as jest.Mock).mockReturnValue({ width: 390, height: 844 });
    renderPanel();

    expect(
      screen.getByRole("dialog", { name: "#history" }),
    ).toBeInTheDocument();
    fireEvent.change(screen.getByRole("textbox", { name: "#versionName" }), {
      target: { value: "Checkpoint" },
    });
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "#createVersion" }));
    });

    expect(mutateAsync).toHaveBeenCalledWith({
      pageId: "page-1",
      data: { name: "Checkpoint" },
    });
  });
});
