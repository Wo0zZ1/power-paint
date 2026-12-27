import { act, renderHook } from "@testing-library/react";
import * as Y from "yjs";

import type { CollaborationUser } from "@/shared/lib/collaboration/types";

import { useComments } from "./useComments";

const user: CollaborationUser = {
  id: "user-1",
  name: ["User"],
  image: null,
  color: "#000000",
};

const setup = () => {
  const first = new Y.Doc();
  const second = new Y.Doc();
  first.on("update", (update) => Y.applyUpdate(second, update));
  return { first, second };
};

describe("useComments hook", () => {
  test("Синхронизирует тред, plain-text ответ и resolve между двумя документами", () => {
    const { first, second } = setup();
    const writer = renderHook(() =>
      useComments({
        document: first,
        pageId: "page-1",
        user,
        canEdit: true,
        online: true,
      }),
    );
    const reader = renderHook(() =>
      useComments({
        document: second,
        pageId: "page-1",
        user,
        canEdit: true,
        online: true,
      }),
    );
    let threadId: string | null = null;

    act(() => {
      threadId = writer.result.current.createThread({
        text: "<b>Hello</b>",
        anchor: null,
      });
    });
    expect(reader.result.current.threads).toHaveLength(1);
    expect(reader.result.current.threads[0].anchor).toBeNull();
    expect(reader.result.current.threads[0].messages[0].text).toBe(
      "<b>Hello</b>",
    );

    act(() => {
      writer.result.current.reply(threadId!, "Reply");
      writer.result.current.setResolved(threadId!, true);
    });

    expect(reader.result.current.threads[0].messages).toHaveLength(2);
    expect(reader.result.current.threads[0].resolvedAt).toEqual(
      expect.any(Number),
    );
    writer.unmount();
    reader.unmount();
    first.destroy();
    second.destroy();
  });

  test.each([
    { canEdit: false, online: true, account: user },
    { canEdit: true, online: false, account: user },
    { canEdit: true, online: true, account: { ...user, id: null } },
  ])(
    "Запрещает мутации без editor rights, сети или аккаунта",
    ({ canEdit, online, account }) => {
      const document = new Y.Doc();
      const { result, unmount } = renderHook(() =>
        useComments({
          document,
          pageId: "page-1",
          user: account,
          canEdit,
          online,
        }),
      );

      expect(
        result.current.createThread({ text: "Hello", anchor: null }),
      ).toBeNull();
      expect(result.current.threads).toEqual([]);
      expect(result.current.canComment).toBe(false);
      unmount();
      document.destroy();
    },
  );
});
