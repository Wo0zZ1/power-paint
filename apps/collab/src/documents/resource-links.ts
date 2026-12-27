import { parseResourceLink } from "@power-paint/contracts";
import { type Doc, XmlText } from "yjs";

export function resourceLinks(document: Doc) {
  const links = new Set<string>();
  for (const node of document.getXmlFragment("content").createTreeWalker(() => true)) {
    if (!(node instanceof XmlText)) continue;
    for (const part of node.toDelta()) {
      const href = part.attributes?.link?.href;
      if (typeof href === "string" && parseResourceLink(href)) links.add(href);
    }
  }
  return [...links];
}
