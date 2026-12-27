import { readFileSync } from "node:fs";

import { expect } from "@playwright/test";

import { authedTest, getPersonalWorkspaceId } from "./fixtures";

authedTest(
  "Владелец скачивает PNG и SVG реальной доски через меню настроек",
  async ({ page }, testInfo) => {
    const workspaceId = await getPersonalWorkspaceId(page.request);
    const created = await page.request.post("/api/boards", {
      data: {
        name: `Export board ${Date.now().toString(36)}`,
        workspaceId,
        accessLevel: "private",
      },
    });
    await expect(created).toBeOK();
    const body = await created.json();
    const boardId = body.board?.id ?? body.id ?? body.boardId;
    expect(boardId).toBeTruthy();
    const shotDir =
      process.env.DND_SCREENSHOT_DIR || testInfo.outputPath("exports");

    await page.goto(`/boards/${boardId}`, { waitUntil: "domcontentloaded" });
    await expect(
      page.getByRole("status", { name: "Connection status" }),
    ).toHaveText("Connected", {
      timeout: 20_000,
    });

    await page.getByLabel("Rectangle").click();
    await page.mouse.move(400, 200);
    await page.mouse.down();
    await page.mouse.move(560, 320);
    await page.mouse.up();

    await page.getByLabel("Text").click();
    await page.mouse.move(600, 200);
    await page.mouse.down();
    await page.mouse.move(900, 300);
    await page.mouse.up();
    await page.mouse.dblclick(750, 250);
    await page.locator("textarea").fill("Board export 2026");
    await page.getByLabel("Select").click();
    await expect(page.locator("textarea")).toHaveCount(0);

    await page
      .getByRole("button", { name: "Preferences", exact: true })
      .click();
    await expect(page.getByText("Show cursors", { exact: true })).toBeVisible();

    const pngDownloadPromise = page.waitForEvent("download", {
      timeout: 20_000,
    });
    await page.getByRole("button", { name: "Save PNG", exact: true }).click();
    const pngDownload = await pngDownloadPromise;
    const pngPath = `${shotDir}/board-live-download.png`;
    await pngDownload.saveAs(pngPath);

    const svgDownloadPromise = page.waitForEvent("download", {
      timeout: 20_000,
    });
    await page.getByRole("button", { name: "Save SVG", exact: true }).click();
    const svgDownload = await svgDownloadPromise;
    const svgPath = `${shotDir}/board-live-download.svg`;
    await svgDownload.saveAs(svgPath);

    await expect(page.getByText(/Could not export the board/)).toHaveCount(0);

    const png = readFileSync(pngPath);
    expect(png.subarray(0, 4)).toEqual(Buffer.from([0x89, 0x50, 0x4e, 0x47]));
    expect(png.readUInt32BE(16)).toBeGreaterThan(100);
    expect(png.readUInt32BE(20)).toBeGreaterThan(50);

    const svg = readFileSync(svgPath, "utf8");
    expect(svg).toContain("<svg");
    expect(svg).toContain("<rect");
    expect(svg).toContain("<text");
    expect(svg).toContain("Board export 2026");
  },
);
