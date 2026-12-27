import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";

import { Injectable, ServiceUnavailableException } from "@nestjs/common";
import { chromium } from "playwright-core";

let mathStyles: string;
function getMathStyles() {
  if (mathStyles) return mathStyles;
  const file = require.resolve("katex/dist/katex.min.css");
  mathStyles = readFileSync(file, "utf8").replace(
    /src:url\(fonts\/([\w.-]+\.woff2)\)[^;}]+/g,
    (_, name: string) =>
      "src:url(data:font/woff2;base64," +
      readFileSync(join(dirname(file), "fonts", name)).toString("base64") +
      ') format("woff2")',
  );
  return mathStyles;
}

const styles = `
	@page { size:A4; margin:18mm; }
	body { font:11pt/1.45 sans-serif; overflow-wrap:anywhere }
	header { font-size:18pt; font-weight:bold }
	section + section { break-before:page }
	h1,h2,h3,h4,h5,h6 { break-after:avoid }
	img { max-width:100%; max-height:220mm; object-fit:contain }
	table { width:100%; border-collapse:collapse }
	td, th { border:1px solid #999; padding:4px }
	blockquote { margin-left:0; padding-left:1em; border-left:3px solid #aaa }
	pre { white-space:pre-wrap; background:#f3f4f6; padding:8px }
	.token.keyword,.token.tag { color:#54258d } .token.string,.token.comment { color:#28583a }
	.task { list-style:none } .task > p:first-of-type { display:inline }
`;

@Injectable()
export class PdfRenderer {
  private rendering = false;

  async render(content: string): Promise<Buffer> {
    if (this.rendering)
      throw new ServiceUnavailableException("PDF renderer is busy");
    this.rendering = true;
    try {
      const browser = await chromium.launch({
        executablePath: process.env.CHROMIUM_EXECUTABLE_PATH,
      });
      const deadline = setTimeout(
        () => void browser.close().catch(() => undefined),
        60000,
      );
      try {
        const page = await browser.newPage({ javaScriptEnabled: false });
        await page.route("**/*", (route) => route.abort());
        await page.setContent(
          '<!doctype html><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\'; img-src data:; font-src data:"><style>' +
            getMathStyles() +
            styles +
            "</style>" +
            content,
          { timeout: 30000 },
        );
        await page.evaluate(async () => {
          await document.fonts.ready;
          await Promise.all(Array.from(document.images, (img) => img.decode()));
        });
        return await page.pdf({
          printBackground: true,
          preferCSSPageSize: true,
        });
      } finally {
        clearTimeout(deadline);
        await browser.close();
      }
    } finally {
      this.rendering = false;
    }
  }
}
