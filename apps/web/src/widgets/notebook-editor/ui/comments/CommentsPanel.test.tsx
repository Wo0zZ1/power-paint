jest.mock("next-intl", () => ({
  useTranslations: () => (key: string) => `#${key}`,
}));

jest.mock("@/shared/lib/hooks", () => ({
  useWindowSize: jest.fn(() => ({ width: 1280, height: 900 })),
}));

jest.mock("../../model/comments/commentAnchors", () => ({
  resolveCommentAnchor: jest.fn(() => null),
}));

import { fireEvent, render, screen } from "@testing-library/react";
import type { Editor } from "@tiptap/core";

import { useWindowSize } from "@/shared/lib/hooks";

import { CommentsPanel } from "./CommentsPanel";

const baseComments = {
  pageId: "page-1",
  threads: [],
  canComment: true,
  signInRequired: false,
  createThread: jest.fn(() => "thread-1"),
  reply: jest.fn(),
  setResolved: jest.fn(),
};

const renderPanel = (comments = baseComments) =>
  render(
    <CommentsPanel
      open
      onOpenChange={jest.fn()}
      comments={comments}
      editor={{} as Editor}
      draftAnchor={null}
      clearDraftAnchor={jest.fn()}
    />,
  );

describe("CommentsPanel component", () => {
  beforeEach(() => jest.clearAllMocks());

  test("Создаёт комментарий к странице как plain text", () => {
    renderPanel();

    fireEvent.change(screen.getByRole("textbox", { name: "#commentInput" }), {
      target: { value: "<b>Hello</b>" },
    });
    fireEvent.click(screen.getByRole("button", { name: "#sendComment" }));

    expect(baseComments.createThread).toHaveBeenCalledWith({
      text: "<b>Hello</b>",
      anchor: null,
    });
  });

  test("Гость получает вход вместо формы комментария", () => {
    renderPanel({ ...baseComments, canComment: false, signInRequired: true });

    expect(
      screen.getByRole("link", { name: "#signInToComment" }),
    ).toHaveAttribute("href", "/signin");
    expect(
      screen.queryByRole("textbox", { name: "#commentInput" }),
    ).not.toBeInTheDocument();
  });

  test("Сохраняет orphan thread с исходным текстом", () => {
    renderPanel({
      ...baseComments,
      threads: [
        {
          id: "thread-1",
          pageId: "page-1",
          anchor: { originalText: "Deleted text" },
          createdAt: 1,
          resolvedAt: null,
          resolvedBy: null,
          messages: [
            {
              id: "message-1",
              text: "Comment",
              createdAt: 1,
              author: {
                id: "user-1",
                name: ["User"],
                image: null,
                color: "#000",
              },
            },
          ],
        },
      ],
    } as never);

    const tab = screen.getByRole("tab", { name: /#fragmentComments/ });
    fireEvent.mouseDown(tab);
    fireEvent.click(tab);
    expect(screen.getByText("#deletedFragment")).toBeInTheDocument();
    expect(screen.getByText("Deleted text")).toBeInTheDocument();
    expect(screen.getByText("Comment")).toBeInTheDocument();
  });

  test("На мобильном открывает полноэкранный Dialog", () => {
    (useWindowSize as jest.Mock).mockReturnValue({ width: 390, height: 844 });
    renderPanel();

    expect(
      screen.getByRole("dialog", { name: "#comments" }),
    ).toBeInTheDocument();
  });
});
