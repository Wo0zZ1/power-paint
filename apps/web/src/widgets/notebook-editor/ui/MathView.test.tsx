jest.mock("mathlive", () => ({}));
jest.mock("next-intl", () => ({
  useTranslations: () => (key: string) => `#${key}`,
}));

import { fireEvent, render, screen } from "@testing-library/react";

import { MathView } from "./MathView";

describe("MathView component", () => {
  test("Изменяет LaTeX через NodeView и удаляет listener при размонтировании", async () => {
    const onChange = jest.fn();
    const { unmount } = render(
      <MathView latex="x" editable onChange={onChange} inline />,
    );
    const field = await screen.findByLabelText("#notebook.editor.formula");

    const mathField = field as HTMLElement & { value: string };
    mathField.value = "x+1";
    fireEvent.input(field);
    expect(onChange).toHaveBeenCalledWith("x+1");

    unmount();
    mathField.value = "x+2";
    fireEvent.input(field);
    expect(onChange).toHaveBeenCalledTimes(1);
  });

  test("Не заменяет локальное значение сфокусированного поля чужим обновлением", async () => {
    const { rerender } = render(
      <MathView latex="x" editable onChange={jest.fn()} inline />,
    );
    const field = await screen.findByLabelText("#notebook.editor.formula");
    const mathField = field as HTMLElement & { value: string };
    field.tabIndex = 0;
    field.focus();
    expect(field).toHaveFocus();
    mathField.value = "local";
    fireEvent.input(field);

    rerender(<MathView latex="remote" editable onChange={jest.fn()} inline />);

    expect(field).toHaveProperty("value", "local");
  });

  test("Использует KaTeX без MathLive в режиме чтения", () => {
    render(
      <MathView latex="x^2" editable={false} onChange={jest.fn()} inline />,
    );

    const formula = screen.getByLabelText("#notebook.editor.formula");
    expect(formula.querySelector(".katex")).toBeInTheDocument();
    expect(formula.tagName.toLowerCase()).not.toBe("math-field");
  });
});
