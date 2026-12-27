jest.mock("next-intl", () => ({
  useTranslations: () => (key: string) => `#${key}`,
}));

jest.mock("next/navigation", () => ({ useRouter: jest.fn() }));

jest.mock("@/entities/notebook/model/mutations", () => ({
  useCreateNotebookMutation: jest.fn(),
}));

import type { Workspace } from "@power-paint/db";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useRouter } from "next/navigation";

import { ROUTES } from "@/shared/config";

import { useCreateNotebookMutation } from "@/entities/notebook/model/mutations";

import { CreateNotebookModal } from "./CreateNotebookModal";

const workspace = { id: "workspace-1", name: "Workspace" } as Workspace;

describe("CreateNotebookModal component", () => {
  const push = jest.fn();
  const mutateAsync = jest.fn();
  const onOpenChange = jest.fn();

  beforeEach(() => {
    jest.clearAllMocks();
    (useRouter as jest.Mock).mockReturnValue({ push });
    (useCreateNotebookMutation as jest.Mock).mockReturnValue({
      isPending: false,
      mutateAsync,
    });
  });

  test("Создаёт тетрадь и открывает её первую страницу", async () => {
    const user = userEvent.setup();
    mutateAsync.mockResolvedValue({ notebook: { id: "notebook-1" } });

    render(
      <CreateNotebookModal
        open
        onOpenChange={onOpenChange}
        workspace={workspace}
      />,
    );
    await user.type(
      screen.getByRole("textbox", { name: "#notebook.create.nameInputLabel" }),
      "My notebook",
    );
    await user.click(screen.getByRole("button", { name: "#create" }));

    await waitFor(() => {
      expect(mutateAsync).toHaveBeenCalledWith({
        name: "My notebook",
        workspaceId: workspace.id,
      });
      expect(push).toHaveBeenCalledWith(ROUTES.NOTEBOOK("notebook-1"));
      expect(onOpenChange).toHaveBeenCalledWith(false);
    });
  });

  test("Не отправляет слишком короткое название", async () => {
    const user = userEvent.setup();
    render(
      <CreateNotebookModal
        open
        onOpenChange={onOpenChange}
        workspace={workspace}
      />,
    );

    await user.type(
      screen.getByRole("textbox", { name: "#notebook.create.nameInputLabel" }),
      "a",
    );

    expect(screen.getByRole("button", { name: "#create" })).toBeDisabled();
    expect(mutateAsync).not.toHaveBeenCalled();
  });
});
