import { act, render, screen } from "@testing-library/react";

import { useInvertableColor } from "@/shared/lib/hooks";

import { ThemeProvider } from "@/app/providers/ThemeProvider";

import { useTheme } from "./useTheme";

describe("theme provider", () => {
  let query: MediaQueryList;
  let matches = false;
  const addEventListener = jest.fn();
  const removeEventListener = jest.fn();
  const originalMatchMedia = window.matchMedia;

  beforeEach(() => {
    window.localStorage.clear();
    addEventListener.mockClear();
    removeEventListener.mockClear();
    matches = false;
    query = {
      get matches() {
        return matches;
      },
      media: "(prefers-color-scheme: dark)",
      onchange: null,
      addEventListener,
      removeEventListener,
      addListener: jest.fn(),
      removeListener: jest.fn(),
      dispatchEvent: jest.fn(() => true),
    };
    Object.defineProperty(window, "matchMedia", {
      configurable: true,
      value: jest.fn(() => query),
    });
  });

  afterEach(() => {
    Object.defineProperty(window, "matchMedia", {
      configurable: true,
      value: originalMatchMedia,
    });
  });

  test("несколько потребителей делят одну системную подписку", () => {
    const Consumer = () => {
      useTheme();
      return null;
    };
    const view = render(
      <ThemeProvider>
        <Consumer />
        <Consumer />
        <Consumer />
      </ThemeProvider>,
    );

    expect(addEventListener).toHaveBeenCalledTimes(1);
    view.unmount();
    expect(removeEventListener).toHaveBeenCalledTimes(1);
  });

  test("смена системной темы обновляет resolvedTheme у потребителя", () => {
    const Consumer = () => {
      const { resolvedTheme } = useTheme();
      return <span>{resolvedTheme}</span>;
    };
    render(
      <ThemeProvider>
        <Consumer />
      </ThemeProvider>,
    );
    expect(screen.getByText("light")).toBeInTheDocument();

    matches = true;
    const listener = addEventListener.mock.calls[0][1] as (
      event: MediaQueryListEvent,
    ) => void;
    act(() => listener({ matches: true } as MediaQueryListEvent));

    expect(screen.getByText("dark")).toBeInTheDocument();
  });

  test("системная тема меняет инвертируемый цвет без локального эффекта", () => {
    const Consumer = () => {
      const { activeColor } = useInvertableColor("#000000");
      return <span>{activeColor}</span>;
    };
    render(
      <ThemeProvider>
        <Consumer />
      </ThemeProvider>,
    );
    expect(screen.getByText("#000000")).toBeInTheDocument();

    matches = true;
    const listener = addEventListener.mock.calls[0][1] as (
      event: MediaQueryListEvent,
    ) => void;
    act(() => listener({ matches: true } as MediaQueryListEvent));

    expect(screen.getByText("#ffffff")).toBeInTheDocument();
  });
});
