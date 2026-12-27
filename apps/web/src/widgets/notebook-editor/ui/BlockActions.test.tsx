/** @jest-environment jsdom */
jest.mock("next-intl", () => ({
  useTranslations: () => (key: string) => key,
}));

import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Editor } from "@tiptap/core";
import StarterKit from "@tiptap/starter-kit";

import { BlockActions } from "./BlockActions";

beforeAll(() => {
  if (!HTMLElement.prototype.hasPointerCapture)
    HTMLElement.prototype.hasPointerCapture = () => false;
  if (!HTMLElement.prototype.setPointerCapture)
    HTMLElement.prototype.setPointerCapture = () => undefined;
  if (!HTMLElement.prototype.releasePointerCapture)
    HTMLElement.prototype.releasePointerCapture = () => undefined;
  if (!HTMLElement.prototype.scrollIntoView)
    HTMLElement.prototype.scrollIntoView = () => undefined;
});

let editor: Editor | null = null;

afterEach(() => {
  if (editor && !editor.isDestroyed) editor.destroy();
  editor = null;
});

function createEditor(content: string) {
  editor = new Editor({
    extensions: [StarterKit],
    content,
  });
  return editor;
}

describe("BlockActions UI", () => {
  test("У первого блока недоступно «вверх», перенос вниз меняет порядок абзацев", async () => {
    const user = userEvent.setup();
    const current = createEditor("<p>Alpha</p><p>Beta</p>");
    current.commands.setTextSelection(2);

    render(<BlockActions editor={current} />);
    await user.click(screen.getByRole("button", { name: "blockActions" }));

    expect(
      await screen.findByRole("menuitem", { name: "upBlock" }),
    ).toHaveAttribute("aria-disabled", "true");
    const down = screen.getByRole("menuitem", { name: "downBlock" });
    expect(down).not.toHaveAttribute("aria-disabled", "true");

    await user.click(down);

    expect(current.state.doc.textContent).toBe("BetaAlpha");
  });

  test("Удаление блока удаляет только выбранный блок и не срабатывает в read-only", async () => {
    const user = userEvent.setup();
    const current = createEditor("<p>Alpha</p><p>Beta</p>");
    current.commands.setTextSelection(9);

    render(<BlockActions editor={current} />);
    await user.click(screen.getByRole("button", { name: "blockActions" }));

    const remove = await screen.findByRole("menuitem", { name: "removeBlock" });
    expect(remove).toBeInTheDocument();

    current.setEditable(false);
    await user.click(remove);
    expect(current.state.doc.textContent).toBe("AlphaBeta");

    current.setEditable(true);
    await user.click(screen.getByRole("button", { name: "blockActions" }));
    await user.click(
      await screen.findByRole("menuitem", { name: "removeBlock" }),
    );
    expect(current.state.doc.textContent).toBe("Alpha");
  });
});
