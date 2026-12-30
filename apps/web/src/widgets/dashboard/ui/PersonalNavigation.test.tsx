import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, fireEvent } from "@testing-library/react";

import { PersonalNavigation } from "./PersonalNavigation";

jest.mock("next-intl", () => ({ useTranslations: () => (key: string) => key }));
jest.mock("next/navigation", () => ({
  useRouter: () => ({ push: jest.fn() }),
}));
jest.mock("@/entities/workspace", () => ({
  useGetManageableWorkspacesQuery: () => ({ data: { items: [] } }),
}));
jest.mock("@/shared/lib/theme", () => ({
  useTheme: () => ({ setThemePreference: jest.fn() }),
}));
const originalObserver = globalThis.ResizeObserver;
jest.mock("@/features/material-actions/MaterialList", () => ({
  MaterialList: ({ panel }: { panel: string }) => <p>{panel}</p>,
}));

test.each(["trash", "invitations"] as const)(
  "переход из письма сразу открывает раздел %s у владельца сессии",
  async (initialPanel) => {
    render(
      <QueryClientProvider client={new QueryClient()}>
        <PersonalNavigation actor="user" initialPanel={initialPanel} />
      </QueryClientProvider>,
    );
    expect(
      await screen.findByRole("dialog", { name: initialPanel }),
    ).toBeVisible();
  },
);
const scroll = Element.prototype.scrollIntoView;
beforeEach(() => {
  globalThis.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
  Element.prototype.scrollIntoView = jest.fn();
});
afterEach(() => {
  globalThis.ResizeObserver = originalObserver;
  Element.prototype.scrollIntoView = scroll;
});
test("Внутри тетради палитра открывает вложенную страницу без постоянной панели", async () => {
  const select = jest.fn();
  render(
    <QueryClientProvider client={new QueryClient()}>
      <PersonalNavigation
        compact
        actor="user"
        pages={[{ id: "child", title: "Section" }]}
        onPage={select}
      />
    </QueryClientProvider>,
  );
  expect(screen.queryByRole("button", { name: "commands" })).toBeNull();
  fireEvent.keyDown(window, { ctrlKey: true, code: "KeyK" });
  fireEvent.click(await screen.findByText("Section"));
  expect(select).toHaveBeenCalledWith("child");
});
