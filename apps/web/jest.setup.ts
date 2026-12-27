import { TextEncoder, TextDecoder } from "util";

// В Node.js 18 и выше TextEncoder и TextDecoder доступны глобально, но в jsdom их нужно импортировать и добавить в глобальный объект
Object.assign(global, { TextDecoder, TextEncoder });

// Импортируем расширенные матчеры для jest из @testing-library/jest-dom
import "@testing-library/jest-dom";

// nwsapi 2.2.27 при :modal / :popover-open вызывает matchesNative -> jsdom matches -> nwsapi,
// что порождает тысячи перехваченных RangeError (~1,5 с на один вызов) в Radix/floating-ui.
if (typeof Element !== "undefined") {
  const elementMatches = Element.prototype.matches;
  Element.prototype.matches = function (this: Element, selector: string) {
    if (selector === ":modal")
      return this instanceof HTMLDialogElement && this.open;
    if (selector === ":popover-open" || selector === ":popover") return false;
    return elementMatches.call(this, selector);
  } as Element["matches"];
}
