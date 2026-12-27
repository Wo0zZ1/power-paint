/** @jest-environment jsdom */
import { Editor } from "@tiptap/core";
import { TableKit } from "@tiptap/extension-table";
import type { Node as PMNode } from "@tiptap/pm/model";
import { TextSelection } from "@tiptap/pm/state";
import StarterKit from "@tiptap/starter-kit";

import { runTableAction } from "./tableActions";

const actions = [
  "addRowBefore",
  "addRowAfter",
  "addColumnBefore",
  "addColumnAfter",
  "deleteRow",
  "deleteColumn",
  "toggleHeaderRow",
  "deleteTable",
] as const;

const editors: Editor[] = [];

afterEach(() => {
  for (const editor of editors.splice(0)) {
    if (!editor.isDestroyed) editor.destroy();
  }
});

function createEditor(content?: string, editable = true) {
  const editor = new Editor({
    extensions: [StarterKit, TableKit],
    editable,
    content:
      content ??
      "<p>before</p><table><tbody><tr><td>a1</td><td>b1</td></tr><tr><td>a2</td><td>b2</td></tr></tbody></table><p>after</p>",
  });
  editors.push(editor);
  return editor;
}

function findTable(doc: Editor["state"]["doc"]): {
  table: PMNode;
  start: number;
} {
  let start = 0;
  for (let index = 0; index < doc.childCount; index++) {
    const child = doc.child(index);
    if (child.type.name === "table") return { table: child, start };
    start += child.nodeSize;
  }
  throw new Error("Table node not found");
}

function putCursorInCell(
  editor: Editor,
  rowIndex: number,
  colIndex: number,
  expectedText: string,
) {
  const doc = editor.state.doc;
  const { table, start } = findTable(doc);
  let rowStart = start + 1;
  for (let index = 0; index < rowIndex; index++) {
    rowStart += table.child(index).nodeSize;
  }
  const row = table.child(rowIndex);
  let cellStart = rowStart + 1;
  for (let index = 0; index < colIndex; index++) {
    cellStart += row.child(index).nodeSize;
  }
  const selection = TextSelection.near(doc.resolve(cellStart + 2));
  editor.view.dispatch(editor.state.tr.setSelection(selection));
  expect(editor.state.selection.$from.parent.textContent).toBe(expectedText);
}

function readRows(editor: Editor): string[][] {
  const { table } = findTable(editor.state.doc);
  const rows: string[][] = [];
  table.forEach((row) => {
    const cells: string[] = [];
    row.forEach((cell) => cells.push(cell.textContent));
    rows.push(cells);
  });
  return rows;
}

function readRowCellTypes(editor: Editor): string[][] {
  const { table } = findTable(editor.state.doc);
  const rows: string[][] = [];
  table.forEach((row) => {
    const types: string[] = [];
    row.forEach((cell) => types.push(cell.type.name));
    rows.push(types);
  });
  return rows;
}

test.each(actions)(
  "Действие %s вне таблицы возвращает false и не меняет документ",
  (action) => {
    const editor = createEditor("<p>outside text</p><p>second paragraph</p>");
    editor.commands.setTextSelection(3);
    const before = editor.getJSON();

    expect(runTableAction(editor, action)).toBe(false);
    expect(editor.getJSON()).toEqual(before);
  },
);

test.each(actions)(
  "Действие %s при read-only внутри таблицы возвращает false и не меняет документ",
  (action) => {
    const editor = createEditor();
    putCursorInCell(editor, 0, 1, "b1");
    editor.setEditable(false);
    expect(editor.isEditable).toBe(false);
    const before = editor.getJSON();

    expect(runTableAction(editor, action)).toBe(false);
    expect(editor.getJSON()).toEqual(before);
  },
);

test("addRowBefore вставляет пустую строку перед строкой курсора и сохраняет порядок данных", () => {
  const editor = createEditor();
  putCursorInCell(editor, 0, 1, "b1");

  expect(runTableAction(editor, "addRowBefore")).toBe(true);
  expect(readRows(editor)).toEqual([
    ["", ""],
    ["a1", "b1"],
    ["a2", "b2"],
  ]);
});

test("addRowAfter вставляет пустую строку после строки курсора между существующими строками", () => {
  const editor = createEditor();
  putCursorInCell(editor, 0, 1, "b1");

  expect(runTableAction(editor, "addRowAfter")).toBe(true);
  expect(readRows(editor)).toEqual([
    ["a1", "b1"],
    ["", ""],
    ["a2", "b2"],
  ]);
});

test("addColumnBefore вставляет пустой столбец между первым и вторым столбцом", () => {
  const editor = createEditor();
  putCursorInCell(editor, 0, 1, "b1");

  expect(runTableAction(editor, "addColumnBefore")).toBe(true);
  expect(readRows(editor)).toEqual([
    ["a1", "", "b1"],
    ["a2", "", "b2"],
  ]);
});

test("addColumnAfter вставляет пустой столбец после столбца курсора в конце строк", () => {
  const editor = createEditor();
  putCursorInCell(editor, 0, 1, "b1");

  expect(runTableAction(editor, "addColumnAfter")).toBe(true);
  expect(readRows(editor)).toEqual([
    ["a1", "b1", ""],
    ["a2", "b2", ""],
  ]);
});

test("deleteRow удаляет только строку курсора и оставляет остальные строки в прежнем порядке", () => {
  const editor = createEditor();
  putCursorInCell(editor, 0, 1, "b1");

  expect(runTableAction(editor, "deleteRow")).toBe(true);
  expect(readRows(editor)).toEqual([["a2", "b2"]]);
});

test("deleteColumn удаляет только столбец курсора и сохраняет соседний столбец в каждой строке", () => {
  const editor = createEditor();
  putCursorInCell(editor, 0, 1, "b1");

  expect(runTableAction(editor, "deleteColumn")).toBe(true);
  expect(readRows(editor)).toEqual([["a1"], ["a2"]]);
});

test("toggleHeaderRow превращает первую строку в заголовки без смены текста и повторно возвращает обычные ячейки", () => {
  const editor = createEditor();
  putCursorInCell(editor, 0, 1, "b1");
  expect(readRowCellTypes(editor)).toEqual([
    ["tableCell", "tableCell"],
    ["tableCell", "tableCell"],
  ]);

  expect(runTableAction(editor, "toggleHeaderRow")).toBe(true);
  expect(readRowCellTypes(editor)).toEqual([
    ["tableHeader", "tableHeader"],
    ["tableCell", "tableCell"],
  ]);
  expect(readRows(editor)).toEqual([
    ["a1", "b1"],
    ["a2", "b2"],
  ]);

  putCursorInCell(editor, 0, 1, "b1");
  expect(runTableAction(editor, "toggleHeaderRow")).toBe(true);
  expect(readRowCellTypes(editor)).toEqual([
    ["tableCell", "tableCell"],
    ["tableCell", "tableCell"],
  ]);
  expect(readRows(editor)).toEqual([
    ["a1", "b1"],
    ["a2", "b2"],
  ]);
});

test("deleteTable удаляет таблицу целиком и сохраняет окружающие абзацы в порядке", () => {
  const editor = createEditor();
  putCursorInCell(editor, 0, 1, "b1");

  expect(runTableAction(editor, "deleteTable")).toBe(true);
  expect(editor.getJSON().content?.map((node) => node.type)).toEqual([
    "paragraph",
    "paragraph",
  ]);
  expect(editor.state.doc.textContent).toBe("beforeafter");
  expect(() => findTable(editor.state.doc)).toThrow("Table node not found");
});

test("editor.destroy освобождает редактор после выполненных действий", () => {
  const editor = createEditor();
  putCursorInCell(editor, 0, 1, "b1");
  expect(runTableAction(editor, "addRowAfter")).toBe(true);

  editor.destroy();

  expect(editor.isDestroyed).toBe(true);
});
