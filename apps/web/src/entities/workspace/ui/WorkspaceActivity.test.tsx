import { fireEvent, render, screen } from "@testing-library/react";

import { useWorkspaceActivity } from "../model/queries";

import { canViewActivity, WorkspaceActivity } from "./WorkspaceActivity";

jest.mock("next-intl", () => ({
  useTranslations: () => (key: string) => key,
  useFormatter: () => ({ dateTime: () => "12:00" }),
}));
jest.mock("../model/queries", () => ({ useWorkspaceActivity: jest.fn() }));

const team = {
  type: "team" as const,
  ownerId: "owner",
  members: [{ userId: "member" }],
};

test("история доступна только владельцу и прямому участнику команды", () => {
  expect(canViewActivity(team, "owner")).toBe(true);
  expect(canViewActivity(team, "member")).toBe(true);
  expect(canViewActivity(team, "public")).toBe(false);
  expect(canViewActivity(team, undefined)).toBe(false);
  expect(canViewActivity({ ...team, type: "personal" }, "owner")).toBe(false);
});

test("при отказе доступа во время догрузки скрывает уже прочитанные события", () => {
  const fetchNextPage = jest.fn();
  const data = {
    pages: [
      {
        items: [
          {
            id: "1",
            actor: { name: "Максим" },
            kind: "created",
            createdAt: "2026-12-29T12:00:00Z",
          },
        ],
      },
    ],
  };
  const query = { data, hasNextPage: true, fetchNextPage };
  (useWorkspaceActivity as jest.Mock).mockReturnValue(query);
  const dialog = (
    <WorkspaceActivity
      workspace={{ id: "team", name: "Team" }}
      actorId="owner"
      onClose={jest.fn()}
    />
  );
  const { rerender } = render(dialog);
  expect(
    screen.getByRole("dialog", { name: "workspace.activity.title" }),
  ).toBeVisible();
  expect(screen.getByText("Максим")).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "workspace.load_more" }));
  expect(fetchNextPage).toHaveBeenCalledTimes(1);
  (useWorkspaceActivity as jest.Mock).mockReturnValue({
    ...query,
    isError: true,
    isFetchNextPageError: true,
    error: new Error("WORKSPACE_ACTIVITY_FORBIDDEN"),
  });
  rerender(<WorkspaceActivity {...dialog.props} />);
  expect(screen.queryByText("Максим")).toBeNull();
  expect(screen.getByRole("alert")).toBeVisible();
});
