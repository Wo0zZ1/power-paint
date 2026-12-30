import * as Y from "yjs";

import type { CollaborationUser } from "@/shared/lib/collaboration/types";

import {
  createBoardComment,
  observeBoardComments,
  readBoardComments,
  replyBoardComment,
  setBoardCommentResolved,
} from "./boardComments";

const boardId = "4d3cc2c1-1b7e-4a62-bf35-c04a93cb0541";
const author: CollaborationUser = {
  id: "1a50e42e-b91f-45f7-b88f-8b4b1e46824c",
  name: ["Анна"],
  color: "#123456",
  image: null,
};
const other: CollaborationUser = {
  ...author,
  id: "e1009a08-eb03-4a3f-86cb-77db20562f75",
  name: ["Иван"],
};
const documents: Y.Doc[] = [];
const createDocument = () => {
  const document = new Y.Doc();
  documents.push(document);
  return document;
};
const create = (document: Y.Doc, text = "Нужно уточнить") =>
  createBoardComment(document, {
    boardId,
    point: { x: 120, y: -40 },
    text,
    user: author,
    canComment: true,
  });

afterEach(() => {
  for (const document of documents) document.destroy();
  documents.length = 0;
});

test("Создаёт обсуждение в мировой точке и синхронизирует его между документами", () => {
  const local = createDocument();
  const remote = createDocument();

  const id = create(local, "  Проверить отступ  ");
  expect(id).not.toBeNull();
  Y.applyUpdate(remote, Y.encodeStateAsUpdate(local));

  const snapshot = readBoardComments(remote);
  expect(snapshot).toHaveLength(1);
  expect(snapshot[0]).toMatchObject({
    id,
    boardId,
    point: { x: 120, y: -40 },
    resolvedAt: null,
    resolvedBy: null,
  });
  expect(snapshot[0].messages[0].text).toBe("Проверить отступ");

  snapshot[0].messages[0].text = "Локальная подмена";
  expect(readBoardComments(remote)[0].messages[0].text).toBe(
    "Проверить отступ",
  );
});

test("Отклоняет пустой текст, нечисловую точку, гостя и запрет записи", () => {
  const document = createDocument();
  for (const text of ["", "   ", "a".repeat(2001)])
    expect(create(document, text)).toBeNull();

  for (const value of [Number.NaN, Number.POSITIVE_INFINITY])
    expect(
      createBoardComment(document, {
        boardId,
        point: { x: value, y: 0 },
        text: "Текст",
        user: author,
        canComment: true,
      }),
    ).toBeNull();

  expect(
    createBoardComment(document, {
      boardId,
      point: { x: 0, y: 0 },
      text: "Текст",
      user: { ...author, id: null },
      canComment: true,
    }),
  ).toBeNull();
  expect(
    createBoardComment(document, {
      boardId,
      point: { x: 0, y: 0 },
      text: "Текст",
      user: author,
      canComment: false,
    }),
  ).toBeNull();
  expect(readBoardComments(document)).toEqual([]);
});

test("Ответы доступны только в открытой теме, а решение можно отменить", () => {
  const document = createDocument();
  const threadId = create(document);
  if (!threadId) throw new Error("Expected a thread");

  expect(
    replyBoardComment(document, {
      threadId,
      text: "  Ответ  ",
      user: other,
      canComment: true,
    }),
  ).toBe(true);
  expect(
    replyBoardComment(document, {
      threadId,
      text: " ",
      user: other,
      canComment: true,
    }),
  ).toBe(false);
  expect(
    setBoardCommentResolved(document, {
      threadId,
      resolved: true,
      user: author,
      canComment: true,
    }),
  ).toBe(true);
  expect(
    replyBoardComment(document, {
      threadId,
      text: "Поздний ответ",
      user: other,
      canComment: true,
    }),
  ).toBe(false);
  expect(
    setBoardCommentResolved(document, {
      threadId,
      resolved: false,
      user: author,
      canComment: true,
    }),
  ).toBe(true);

  const [thread] = readBoardComments(document);
  expect(thread.messages.map((message) => message.text)).toEqual([
    "Нужно уточнить",
    "Ответ",
  ]);
  expect(thread.resolvedAt).toBeNull();
  expect(thread.resolvedBy).toBeNull();
});

test("Независимые ответы не теряются при слиянии двух реплик", () => {
  const local = createDocument();
  const remote = createDocument();
  const threadId = create(local);
  if (!threadId) throw new Error("Expected a thread");
  Y.applyUpdate(remote, Y.encodeStateAsUpdate(local));

  replyBoardComment(local, {
    threadId,
    text: "Ответ слева",
    user: author,
    canComment: true,
  });
  replyBoardComment(remote, {
    threadId,
    text: "Ответ справа",
    user: other,
    canComment: true,
  });
  Y.applyUpdate(remote, Y.encodeStateAsUpdate(local));
  Y.applyUpdate(local, Y.encodeStateAsUpdate(remote));

  for (const document of [local, remote]) {
    const [thread] = readBoardComments(document);
    expect(thread.messages).toHaveLength(3);
    expect(thread.messages.map((message) => message.text)).toEqual(
      expect.arrayContaining(["Ответ слева", "Ответ справа"]),
    );
  }
});

test("Подписка получает независимый снимок и прекращает вызовы после cleanup", () => {
  const document = createDocument();
  const listener = jest.fn();
  const stop = observeBoardComments(document, listener);
  create(document);

  expect(listener).toHaveBeenCalledTimes(1);
  expect(listener.mock.calls[0][0][0].boardId).toBe(boardId);
  stop();
  create(document, "Вторая тема");
  expect(listener).toHaveBeenCalledTimes(1);
});
