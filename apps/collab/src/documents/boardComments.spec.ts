import * as Y from "yjs";

import { readBoardComment } from "./boardComments";

const boardId = "4d3cc2c1-1b7e-4a62-bf35-c04a93cb0541";
const threadId = "6a70b560-3d62-4b9d-bf27-27e2c03c3495";
const messageId = "9219b1ec-c0c4-4f1b-8b9d-cf00fa889c53";
const actor = "1a50e42e-b91f-45f7-b88f-8b4b1e46824c";
const previous = "e1009a08-eb03-4a3f-86cb-77db20562f75";

function state(
  overrides: { boardId?: string; resolvedAt?: number | null } = {},
) {
  const document = new Y.Doc();
  const thread = new Y.Map<unknown>();
  const messages = new Y.Array<unknown>();
  messages.push([
    {
      id: crypto.randomUUID(),
      text: "Первый комментарий",
      author: { id: previous },
      createdAt: 1,
    },
    {
      id: messageId,
      text: "Ответ @Анна",
      author: { id: actor },
      createdAt: 2,
    },
  ]);
  thread.set("boardId", overrides.boardId ?? boardId);
  thread.set("point", { x: 10, y: 20 });
  thread.set("messages", messages);
  thread.set("resolvedAt", overrides.resolvedAt ?? null);
  document.getMap("comments").set(threadId, thread);
  const result = Y.encodeStateAsUpdate(document);
  document.destroy();
  return result;
}

const read = (input: Partial<Parameters<typeof readBoardComment>[1]> = {}) =>
  readBoardComment(state(), {
    boardId,
    threadId,
    messageId,
    actor,
    ...input,
  });

test("Читает текст и прежних участников только из синхронизированной темы", () => {
  expect(read()).toEqual({
    text: "Ответ @Анна",
    participantIds: [previous],
  });
});

test("Отклоняет чужую доску, неизвестное сообщение и решённую тему", () => {
  expect(() => read({ boardId: crypto.randomUUID() })).toThrow(
    expect.objectContaining({ status: 409 }),
  );
  expect(() => read({ messageId: crypto.randomUUID() })).toThrow(
    expect.objectContaining({ status: 409 }),
  );
  expect(() =>
    readBoardComment(state({ resolvedAt: Date.now() }), {
      boardId,
      threadId,
      messageId,
      actor,
    }),
  ).toThrow(expect.objectContaining({ status: 409 }));
});

test("Не позволяет отправить событие от чужого имени или для гостя", () => {
  expect(() => read({ actor: previous })).toThrow(
    expect.objectContaining({ status: 403 }),
  );
  expect(() => read({ actor: null })).toThrow(
    expect.objectContaining({ status: 403 }),
  );
});
