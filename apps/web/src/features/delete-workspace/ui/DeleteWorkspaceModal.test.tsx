jest.mock("next-intl", () => ({
  useTranslations: () => (key: string) => "#" + key,
}));

import type { WorkspaceWithAccess } from "@power-paint/contracts";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { PropsWithChildren } from "react";

import { DeleteWorkspaceModal } from "./DeleteWorkspaceModal";

const workspace: WorkspaceWithAccess = {
  workspace: {
    id: "w1",
    name: "Команда",
    ownerId: "u1",
    type: "team",
    accessLevel: "private",
    preview: null,
    createdAt: new Date("2026-12-27T10:00:00.000Z"),
    updatedAt: new Date("2026-12-27T10:00:00.000Z"),
    boards: [],
    members: [],
  },
  accessRole: "OWNER",
};

let queryClient: QueryClient;
const originalFetch = globalThis.fetch;

function Providers({ children }: PropsWithChildren) {
  return (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
}

describe("DeleteWorkspaceModal component", () => {
  beforeEach(() => {
    queryClient = new QueryClient({
      defaultOptions: { mutations: { retry: false } },
    });
    Object.defineProperty(globalThis, "fetch", {
      configurable: true,
      writable: true,
      value: jest.fn(),
    });
    jest.spyOn(console, "error").mockImplementation(() => {});
  });

  afterEach(() => {
    jest.restoreAllMocks();
    Object.defineProperty(globalThis, "fetch", {
      configurable: true,
      writable: true,
      value: originalFetch,
    });
  });

  test.each([
    {
      status: 409,
      expectedText: "#materials.workspaceBlocked",
    },
    {
      status: 500,
      expectedText: "#materials.error",
    },
  ])(
    "Показывает ошибку удаления области при ответе $status",
    async ({ status, expectedText }) => {
      const request = jest
        .spyOn(globalThis, "fetch")
        .mockResolvedValue({ ok: false, status } as Response);
      const onOpenChange = jest.fn();
      const user = userEvent.setup();

      render(
        <DeleteWorkspaceModal
          workspace={workspace}
          open
          onOpenChange={onOpenChange}
        />,
        { wrapper: Providers },
      );

      await user.type(
        screen.getByRole("textbox", { name: "#workspace.delete.inputLabel" }),
        workspace.workspace.name,
      );
      await user.click(screen.getByRole("button", { name: "#confirm" }));

      await waitFor(() =>
        expect(screen.getByRole("alert")).toHaveTextContent(expectedText),
      );
      expect(request).toHaveBeenCalledTimes(1);
      expect(onOpenChange).not.toHaveBeenCalledWith(false);
    },
  );

  test("Успешное удаление закрывает диалог", async () => {
    jest.spyOn(globalThis, "fetch").mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => workspace,
    } as Response);
    const onOpenChange = jest.fn();
    const user = userEvent.setup();

    render(
      <DeleteWorkspaceModal
        workspace={workspace}
        open
        onOpenChange={onOpenChange}
      />,
      { wrapper: Providers },
    );

    await user.type(
      screen.getByRole("textbox", { name: "#workspace.delete.inputLabel" }),
      workspace.workspace.name,
    );
    await user.click(screen.getByRole("button", { name: "#confirm" }));

    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));
  });
});
