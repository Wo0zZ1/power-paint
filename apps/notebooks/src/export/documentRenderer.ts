import {
  PayloadTooLargeException,
  UnprocessableEntityException,
} from "@nestjs/common";
import katex from "katex";
import Prism from "prismjs";
import * as Y from "yjs";

const escape = (value: string) =>
  value.replace(
    /[&<>"']/g,
    (ch) =>
      ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;",
      })[ch]!,
  );

const tags: Record<string, string> = {
  paragraph: "p",
  blockquote: "blockquote",
  bulletList: "ul",
  listItem: "li",
  table: "table",
  tableRow: "tr",
  taskList: "ul",
};
const markTags: Record<string, string> = {
  bold: "strong",
  italic: "em",
  underline: "u",
  strike: "s",
  code: "code",
};

function renderText(value: Y.XmlText) {
  let html = "";
  for (const delta of value.toDelta()) {
    if (typeof delta.insert !== "string") continue;
    let text = escape(delta.insert);
    for (const [name, attrs] of Object.entries(delta.attributes ?? {})) {
      const tag = Object.hasOwn(markTags, name) && markTags[name];
      if (tag) text = "<" + tag + ">" + text + "</" + tag + ">";
      if (
        name === "link" &&
        attrs &&
        typeof attrs === "object" &&
        "href" in attrs &&
        typeof attrs.href === "string" &&
        /^https?:\/\//i.test(attrs.href)
      )
        text = '<a href="' + escape(attrs.href) + '">' + text + "</a>";
    }
    html += text;
  }
  return html;
}

export async function renderPage(
  title: string,
  state: Uint8Array,
  image: (id: string) => Promise<string>,
) {
  const doc = new Y.Doc();
  let nodes = 0;
  async function render(
    node: Y.XmlElement | Y.XmlText | Y.XmlHook,
    depth: number,
  ): Promise<string> {
    if (++nodes > 50000 || depth > 100)
      throw new PayloadTooLargeException("PDF content is too complex");
    if (node instanceof Y.XmlText) return renderText(node);
    if (!(node instanceof Y.XmlElement)) return "";
    const name = node.nodeName;
    const attrs = node.getAttributes();
    if (name === "hardBreak") return "<br>";
    if (name === "horizontalRule") return "<hr>";
    if (name === "inlineMath" || name === "blockMath") {
      const latex = String(attrs.latex ?? "");
      if (latex.length > 16000)
        throw new PayloadTooLargeException("PDF formula is too large");
      return katex.renderToString(latex, {
        displayMode: name === "blockMath",
        trust: false,
        throwOnError: false,
        maxExpand: 500,
        maxSize: 32,
      });
    }
    if (name === "notebookFile")
      return "<p>" + escape(String(attrs.name ?? "")) + "</p>";
    if (name === "notebookImage") {
      const src = await image(String(attrs.attachmentId ?? ""));
      return (
        '<img src="' + src + '" alt="' + escape(String(attrs.name ?? "")) + '">'
      );
    }
    if (name === "codeBlock") {
      const source = node
        .toArray()
        .filter((n) => n instanceof Y.XmlText)
        .flatMap((n) =>
          n
            .toDelta()
            .map((d: { insert: unknown }) =>
              typeof d.insert === "string" ? d.insert : "",
            ),
        )
        .join("");
      const language = String(attrs.language ?? "");
      const grammar = Object.hasOwn(Prism.languages, language)
        ? Prism.languages[language]
        : undefined;
      const code =
        grammar && typeof grammar === "object" && source.length < 32000
          ? Prism.highlight(source, grammar, language)
          : escape(source);
      return "<pre><code>" + code + "</code></pre>";
    }
    let children = "";
    for (const child of node.toArray())
      children += await render(child, depth + 1);
    if (name === "heading") {
      const level = Math.min(
        6,
        Math.max(1, Number.parseInt(String(attrs.level), 10) || 1),
      );
      return "<h" + level + ">" + children + "</h" + level + ">";
    }
    if (name === "orderedList")
      return (
        '<ol start="' +
        (Number.parseInt(String(attrs.start), 10) || 1) +
        '">' +
        children +
        "</ol>"
      );
    if (name === "taskItem")
      return (
        '<li class="task"><input type="checkbox" disabled' +
        (String(attrs.checked) === "true" ? " checked" : "") +
        ">" +
        children +
        "</li>"
      );
    if (name === "tableHeader" || name === "tableCell") {
      const tag = name === "tableHeader" ? "th" : "td";
      const span = (raw: unknown) =>
        Math.min(100, Math.max(1, Number.parseInt(String(raw), 10) || 1));
      return (
        "<" +
        tag +
        ' colspan="' +
        span(attrs.colspan) +
        '" rowspan="' +
        span(attrs.rowspan) +
        '">' +
        children +
        "</" +
        tag +
        ">"
      );
    }
    if (!Object.hasOwn(tags, name)) return children;
    return "<" + tags[name] + ">" + children + "</" + tags[name] + ">";
  }
  try {
    try {
      Y.applyUpdate(doc, state);
    } catch {
      throw new UnprocessableEntityException("Invalid page document");
    }
    let content = "";
    for (const node of doc.getXmlFragment("content").toArray())
      content += await render(node, 1);
    return "<section><h1>" + escape(title) + "</h1>" + content + "</section>";
  } finally {
    doc.destroy();
  }
}

export const notebookHeading = (title: string) =>
  "<header>" + escape(title) + "</header>";
