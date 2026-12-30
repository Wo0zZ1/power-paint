import type Konva from "konva";
import type { IRect } from "konva/lib/types";

export function pngRatio(width: number, height: number) {
  return Math.min(
    1,
    16000 / Math.max(width, height),
    Math.sqrt((32000000 - 2 * 16000 - 1) / (width * height)),
  );
}

function svg(tag: string, attrs: Record<string, string | number>) {
  const node = document.createElementNS("http://www.w3.org/2000/svg", tag);
  for (const [key, value] of Object.entries(attrs))
    node.setAttribute(key, String(value));
  return node;
}

function color(value: unknown) {
  return typeof value === "string" &&
    /^(#[\da-f]{3,8}|[a-z]+|(?:rgb|hsl)a?\([\d.,% /+-]+\))$/i.test(value)
    ? value
    : "none";
}

function fill(shape: Konva.Shape, root: Element, index: number) {
  if (shape.fillEnabled() === false) return "none";
  const priority = shape.fillPriority();
  if (priority !== "linear-gradient" && priority !== "radial-gradient")
    return color(shape.fill());
  const radial = priority === "radial-gradient";
  const from = shape.fillLinearGradientStartPoint();
  const to = shape.fillLinearGradientEndPoint();
  const center = shape.fillRadialGradientEndPoint();
  const id = "paint" + index;
  const common = { id, gradientUnits: "userSpaceOnUse" };
  const gradient = radial
    ? svg("radialGradient", {
        ...common,
        cx: center.x,
        cy: center.y,
        r: shape.fillRadialGradientEndRadius(),
      })
    : svg("linearGradient", {
        ...common,
        x1: from.x,
        y1: from.y,
        x2: to.x,
        y2: to.y,
      });
  const stops = radial
    ? shape.fillRadialGradientColorStops()
    : shape.fillLinearGradientColorStops();
  for (let i = 0; i < stops.length; i += 2)
    gradient.append(
      svg("stop", { offset: stops[i], "stop-color": color(stops[i + 1]) }),
    );
  root.append(gradient);
  return "url(#" + id + ")";
}

function strokePath(line: Konva.Line) {
  const points = line.points();
  if (points.length <= 4 || !line.tension()) return "M" + points.join(" ");
  const controls: number[] = line.getTensionPoints();
  let d =
    "M" + points.slice(0, 2).join(" ") + " Q" + controls.slice(0, 4).join(" ");
  for (let i = 4; i < controls.length - 2; i += 6)
    d += " C" + controls.slice(i, i + 6).join(" ");
  return d + " Q" + controls.slice(-2).concat(points.slice(-2)).join(" ");
}

const CORS_EXPORT_ERROR =
  "Board image export failed: canvas is tainted by cross-origin image data (CORS required)";

function measureContext(label: Konva.Text) {
  const context = document.createElement("canvas").getContext("2d");
  if (!context) throw new Error("Canvas unavailable");
  const family = label
    .fontFamily()
    .split(",")
    .map((part) => {
      const name = part.trim();
      return /\s/.test(name) && !/^["']/.test(name) ? `"${name}"` : name;
    })
    .join(", ");
  context.font = `${label.fontStyle()} ${label.fontVariant()} ${label.fontSize()}px ${family}`;
  return context;
}

function textNode(label: Konva.Text) {
  const size = label.fontSize();
  const step = size * label.lineHeight();
  const scale = (side: string) =>
    side === "center" || side === "middle"
      ? 0.5
      : side === "right" || side === "bottom"
        ? 1
        : 0;
  const offset =
    scale(label.verticalAlign()) *
    (label.height() - label.textArr.length * step);
  const text = svg("text", {
    "font-family": label.fontFamily(),
    "font-size": size,
    "dominant-baseline": "central",
    "xml:space": "preserve",
  });
  const justify = label.align() === "justify";
  const context = justify ? measureContext(label) : null;
  label.textArr.forEach((row, i) => {
    const y = offset + (i + 0.5) * step;
    const parts = row.text.split(" ");
    if (justify && context && !row.lastInParagraph && parts.length > 1) {
      // Konva растягивает только пробелы всех строк, кроме последней в абзаце.
      const extra = (label.width() - row.width) / (parts.length - 1);
      const spaceWidth = context.measureText(" ").width;
      let x = 0;
      parts.forEach((part, p) => {
        if (part) {
          const span = svg("tspan", { x: Math.round(x * 100) / 100, y });
          span.textContent = part;
          text.append(span);
          x += context.measureText(part).width;
        }
        if (p < parts.length - 1) x += spaceWidth + extra;
      });
      return;
    }
    const span = svg("tspan", {
      x: scale(label.align()) * (label.width() - row.width),
      y,
    });
    span.textContent = row.text;
    text.append(span);
  });
  return text;
}

function geometry(shape: Konva.Shape) {
  const width = shape.width(),
    height = shape.height();
  switch (shape.getClassName()) {
    case "Rect":
      return svg("rect", { width, height });
    case "Ellipse":
      return svg("ellipse", { rx: width / 2, ry: height / 2 });
    case "Line":
      return svg("path", {
        d: strokePath(shape as Konva.Line),
        "stroke-linecap": "round",
        "stroke-linejoin": "round",
      });
    case "Text":
      return textNode(shape as Konva.Text);
    case "Image": {
      const source = (shape as Konva.Image).image() as HTMLImageElement;
      const naturalWidth = source.naturalWidth || source.width;
      const naturalHeight = source.naturalHeight || source.height;
      if (!naturalWidth || !naturalHeight)
        throw new Error("Board image is not loaded");
      const canvas = document.createElement("canvas");
      canvas.width = naturalWidth;
      canvas.height = naturalHeight;
      const context = canvas.getContext("2d");
      if (!context) throw new Error("Canvas unavailable");
      let href: string;
      try {
        context.drawImage(source, 0, 0);
        href = canvas.toDataURL();
      } catch {
        throw new Error(CORS_EXPORT_ERROR);
      }
      const group = svg("g", {});
      group.append(
        svg("image", {
          width,
          height,
          preserveAspectRatio: "none",
          href,
        }),
        svg("rect", { width, height, fill: "none" }),
      );
      return group;
    }
    default:
      throw new Error("Unsupported board shape");
  }
}

export function boardSvg(
  shapes: Konva.Shape[],
  { x, y, width, height }: IRect,
  background: string,
) {
  const root = svg("svg", {
    width,
    height,
    viewBox: [x, y, width, height].join(" "),
  });
  root.append(svg("rect", { x, y, width, height, fill: color(background) }));
  shapes.forEach((shape, i) => {
    const isImage = shape.getClassName() === "Image";
    const node = geometry(shape);
    node.setAttribute(
      "transform",
      "matrix(" + shape.getTransform().getMatrix().join(" ") + ")",
    );
    node.setAttribute("opacity", String(shape.opacity()));
    // У картинки рамка рисуется отдельным rect поверх image, без обводки на обёртке g.
    const paint = isImage ? node.lastElementChild! : node;
    paint.setAttribute("fill", isImage ? "none" : fill(shape, root, i));
    if (shape.stroke()) {
      paint.setAttribute("stroke", color(shape.stroke()));
      paint.setAttribute("stroke-width", String(shape.strokeWidth()));
      paint.setAttribute("paint-order", isImage ? "normal" : "stroke fill");
      if (shape.dash()?.length)
        paint.setAttribute("stroke-dasharray", shape.dash().join(" "));
    }
    root.append(node);
  });
  return new XMLSerializer().serializeToString(root);
}

export async function exportBoard(
  layer: Konva.Layer,
  background: string,
  format: "png" | "svg",
) {
  const copy = layer.clone({ listening: false });
  try {
    const shapes = copy.getChildren() as Konva.Shape[];
    shapes.forEach((shape) => shape.visible(true));
    if (
      !shapes.length ||
      shapes.some(
        (s) =>
          !s.id() ||
          !s.visible() ||
          (s.getClassName() === "Image" && !(s as Konva.Image).image()),
      )
    )
      throw new Error("Board is not ready");
    const bounds = copy.getClientRect();
    const { width, height } = bounds;
    if (!Number.isFinite(width + height) || width <= 0 || height <= 0)
      throw new Error("Invalid board bounds");
    if (format === "svg")
      return new Blob([boardSvg(shapes, bounds, background)], {
        type: "image/svg+xml",
      });
    const ratio = pngRatio(width, height);
    try {
      const canvas = copy.toCanvas({
        ...bounds,
        width: Math.ceil(width * ratio) / ratio,
        height: Math.ceil(height * ratio) / ratio,
        pixelRatio: ratio,
      });
      const context = canvas.getContext("2d");
      if (!context) throw new Error("Canvas unavailable");
      context.globalCompositeOperation = "destination-over";
      context.fillStyle = background;
      context.fillRect(0, 0, canvas.width, canvas.height);
      return await new Promise<Blob>((resolve, reject) =>
        canvas.toBlob((blob) =>
          blob ? resolve(blob) : reject(new Error("PNG encoding failed")),
        ),
      );
    } catch (error) {
      if (error instanceof DOMException && error.name === "SecurityError")
        throw new Error(CORS_EXPORT_ERROR);
      throw error;
    }
  } finally {
    copy.destroy();
  }
}
