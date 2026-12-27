jest.mock("next-intl", () => ({
  useTranslations: () => (key: string) => key,
}));

jest.mock("@/shared/lib/collaboration/useAwarenessUser", () => ({
  useAwarenessUser: () => ({
    id: "alice",
    name: ["Alice"],
    image: null,
    color: "#000000",
  }),
}));

jest.mock("@/shared/lib/collaboration/useProviderAwareness", () => ({
  useProviderAwareness: () => ({ states: new Map(), clientId: 1, now: 0 }),
}));

jest.mock("@/shared/ui/collaboration/ActiveUsers", () => ({
  ActiveUsers: () => <div />,
}));

jest.mock("../model/useNotebookProvider", () => ({
  useNotebookProvider: jest.fn(),
}));

import { render } from "@testing-library/react";

import { useNotebookProvider } from "../model/useNotebookProvider";

import { NotebookEditor } from "./NotebookEditor";

const page = {
  id: "page-1",
  notebookId: "notebook-1",
  title: "Page",
  revision: 1,
};

test("Передаёт запрет подключения неподтверждённой страницы в provider", () => {
  (useNotebookProvider as jest.Mock).mockReturnValue(null);
  const ConnectableEditor = NotebookEditor as (
    props: Parameters<typeof NotebookEditor>[0] & { canConnect?: boolean },
  ) => ReturnType<typeof NotebookEditor>;

  render(
    <ConnectableEditor
      notebookId="notebook-1"
      page={page as Parameters<typeof NotebookEditor>[0]["page"]}
      accessRole="EDITOR"
      canConnect={false}
    />,
  );

  expect(useNotebookProvider).toHaveBeenCalledWith(
    "page-1",
    expect.objectContaining({ id: "alice" }),
    false,
  );
});
