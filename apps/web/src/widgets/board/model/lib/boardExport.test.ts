import { boardSvg, exportBoard, pngRatio } from "./boardExport";

it("ограничивает размер растра для длинной и большой доски", () => {
  expect(pngRatio(100, 50)).toBe(1);
  expect(pngRatio(32000, 10)).toBeLessThanOrEqual(0.5);
  expect(pngRatio(16000, 16000) ** 2 * 16000 ** 2).toBeLessThanOrEqual(
    32000000,
  );
});

it("сохраняет отрицательные координаты, порядок и поворот, экранирует текст", () => {
  const bounds = { x: -200, y: -50, width: 8100, height: 100 };
  const matrix = [0, 1, -1, 0, 7800, 0];
  const base = {
    getTransform: () => ({ getMatrix: () => matrix }),
    opacity: () => 0.5,
    width: () => 70,
    height: () => 40,
    fillEnabled: () => true,
    fillPriority: () => "color",
    fill: () => "red",
    stroke: () => undefined,
  };
  const rect = { ...base, getClassName: () => "Rect" };
  const label = {
    ...base,
    getClassName: () => "Text",
    textArr: [{ text: "<script>&", width: 20 }],
    fontSize: () => 14,
    fontFamily: () => "Arial",
    align: () => "left",
    verticalAlign: () => "top",
    lineHeight: () => 1.2,
  };
  const svg = boardSvg([rect, label] as never, bounds, "#fff");
  expect(svg).toContain('viewBox="-200 -50 8100 100"');
  expect(svg).toContain("matrix(0 1 -1 0 7800 0)");
  expect(svg).toContain("&lt;script&gt;&amp;");
  expect(svg).not.toContain("<script>");
  expect(svg.indexOf("<rect")).toBeLessThan(svg.indexOf("<text"));
});

describe("версия и CORS-границы экспорта доски", () => {
  const bounds = { x: 0, y: 0, width: 120, height: 60 };
  const base = {
    id: () => "shape-1",
    visible: () => true,
    getTransform: () => ({ getMatrix: () => [1, 0, 0, 1, 0, 0] }),
    opacity: () => 1,
    width: () => 120,
    height: () => 60,
    fillEnabled: () => true,
    fillPriority: () => "color",
    fill: () => "#000000",
    stroke: () => undefined,
    dash: () => [],
    fontStyle: () => "normal",
    fontVariant: () => "normal",
  };

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("растягивает пробелы строки justify до ширины блока и оставляет последнюю строку слева", () => {
    jest.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({
      measureText: (text: string) => ({ width: text.length * 10 }),
    } as unknown as CanvasRenderingContext2D);
    const label = {
      ...base,
      getClassName: () => "Text",
      fontSize: () => 14,
      fontFamily: () => "Arial, sans-serif",
      align: () => "justify",
      verticalAlign: () => "top",
      lineHeight: () => 1.2,
      textArr: [
        { text: "aa bb cc", width: 80, lastInParagraph: false },
        { text: "dd ee", width: 50, lastInParagraph: true },
      ],
    };

    const markup = boardSvg([label as never], bounds, "#fff");
    const doc = new DOMParser().parseFromString(markup, "image/svg+xml");
    const rows = Array.from(doc.querySelectorAll("text > tspan"));

    expect(rows).toHaveLength(4);
    expect(rows.map((row) => row.getAttribute("x"))).toEqual([
      "0",
      "50",
      "100",
      "0",
    ]);
    expect(rows.map((row) => row.textContent)).toEqual([
      "aa",
      "bb",
      "cc",
      "dd ee",
    ]);
    const firstY = rows[0].getAttribute("y");
    expect(rows[1].getAttribute("y")).toBe(firstY);
    expect(rows[2].getAttribute("y")).toBe(firstY);
    expect(Number(rows[3].getAttribute("y"))).toBeGreaterThan(Number(firstY));
    expect(doc.querySelector("text")?.getAttribute("font-family")).toBe(
      "Arial, sans-serif",
    );
  });

  it("не дублирует обводку картинки на внешнем g и внутреннем rect", () => {
    jest.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({
      drawImage: jest.fn(),
    } as unknown as CanvasRenderingContext2D);
    jest
      .spyOn(HTMLCanvasElement.prototype, "toDataURL")
      .mockReturnValue("data:image/png;base64,AAAA");
    const picture = {
      ...base,
      getClassName: () => "Image",
      image: () => ({ naturalWidth: 20, naturalHeight: 20 }),
      stroke: () => "#222222",
      strokeWidth: () => 4,
    };

    const markup = boardSvg([picture as never], bounds, "#fff");
    const doc = new DOMParser().parseFromString(markup, "image/svg+xml");
    const group = doc.querySelector("svg > g")!;
    const rect = group.querySelector("rect")!;
    const image = group.querySelector("image")!;

    expect(group.hasAttribute("stroke")).toBe(false);
    expect(rect.getAttribute("stroke")).toBe("#222222");
    expect(rect.getAttribute("fill")).toBe("none");
    expect(image.hasAttribute("stroke")).toBe(false);
    expect(image.getAttribute("href")).toBe("data:image/png;base64,AAAA");
  });

  it("при tainted canvas в SVG выбрасывает понятную ошибку CORS", () => {
    jest.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({
      drawImage: jest.fn(),
    } as unknown as CanvasRenderingContext2D);
    jest
      .spyOn(HTMLCanvasElement.prototype, "toDataURL")
      .mockImplementation(() => {
        throw new DOMException(
          "Tainted canvases may not be exported",
          "SecurityError",
        );
      });
    const picture = {
      ...base,
      getClassName: () => "Image",
      image: () => ({ naturalWidth: 20, naturalHeight: 20 }),
    };

    expect(() => boardSvg([picture as never], bounds, "#fff")).toThrow(
      /cross-origin|CORS/i,
    );
  });

  it("экспортирует объект, скрытый только отсечением за экраном", async () => {
    let isVisible = false;
    const visible = jest.fn((value?: boolean) => {
      if (value === undefined) return isVisible;
      isVisible = value;
    });
    const shape = {
      ...base,
      visible,
      getClassName: () => "Rect",
    };
    const copy = {
      getChildren: () => [shape],
      getClientRect: () => bounds,
      destroy: jest.fn(),
    };
    const layer = { clone: () => copy };

    await expect(
      exportBoard(layer as never, "#fff", "svg"),
    ).resolves.toBeInstanceOf(Blob);
    expect(visible).toHaveBeenCalledWith(true);
    expect(copy.destroy).toHaveBeenCalledTimes(1);
  });

  it("при tainted canvas в PNG выбрасывает понятную ошибку и уничтожает копию слоя", async () => {
    const copy = {
      getChildren: () => [
        {
          id: () => "img-1",
          visible: () => true,
          getClassName: () => "Image",
          image: () => ({}),
        },
      ],
      getClientRect: () => bounds,
      toCanvas: () => ({
        getContext: () => ({
          globalCompositeOperation: "",
          fillStyle: "",
          fillRect: jest.fn(),
        }),
        width: 120,
        height: 60,
        toBlob: () => {
          throw new DOMException("Tainted", "SecurityError");
        },
      }),
      destroy: jest.fn(),
    };
    const layer = { clone: () => copy };

    await expect(exportBoard(layer as never, "#fff", "png")).rejects.toThrow(
      /cross-origin|CORS/i,
    );
    expect(copy.destroy).toHaveBeenCalledTimes(1);
  });
});
