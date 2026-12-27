import { resolveActiveBlock, resolveScrolledBlock } from "./activeBlock";

const now = 100_000;

describe("resolveActiveBlock", () => {
  test("Фокус имеет приоритет над указателем и прокруткой", () => {
    expect(
      resolveActiveBlock({
        focused: "a",
        hovered: "b",
        hoverExpiresAt: now + 1000,
        scrolled: "c",
        now,
      }),
    ).toBe("a");
  });

  test("Удерживает указатель 30 секунд и затем возвращается к прокрутке", () => {
    const input = {
      focused: null,
      hovered: "b",
      hoverExpiresAt: now + 30_000,
      scrolled: "c",
    };
    expect(resolveActiveBlock({ ...input, now })).toBe("b");
    expect(resolveActiveBlock({ ...input, now: now + 30_001 })).toBe("c");
  });

  test("Прокрутка сбрасывает выбор указателя", () => {
    expect(
      resolveActiveBlock({
        focused: null,
        hovered: null,
        hoverExpiresAt: null,
        scrolled: "c",
        now,
      }),
    ).toBe("c");
  });
});

describe("resolveScrolledBlock", () => {
  test("Выбирает блок на линии и первый при равном расстоянии", () => {
    const blocks = [
      { id: "first", top: 100, bottom: 200 },
      { id: "second", top: 400, bottom: 500 },
    ];
    expect(resolveScrolledBlock({ blocks, scrollLine: 150 })).toBe("first");
    expect(resolveScrolledBlock({ blocks, scrollLine: 300 })).toBe("first");
  });

  test("Пропускает скрытые и служебные блоки, включая пустой абзац", () => {
    const blocks = [
      { id: "service", top: 250, bottom: 350, service: true },
      { id: "hidden", top: 250, bottom: 350, hidden: true },
      { id: "empty", top: 300, bottom: 300 },
    ];
    expect(resolveScrolledBlock({ blocks, scrollLine: 300 })).toBe("empty");
  });

  test("Возвращает null без видимых блоков", () => {
    expect(resolveScrolledBlock({ blocks: [], scrollLine: 300 })).toBeNull();
  });
});
