import { randomUUID } from "node:crypto";
import { expect, type Page } from "@playwright/test";
import { authedTest, getPersonalWorkspaceId } from "./fixtures";

async function setup(page: Page) {
  const workspaceId = await getPersonalWorkspaceId(page.request);
  const { notebook } = await (
    await page.request.post("/api/notebooks", {
      data: {
        workspaceId,
        name: "Tools " + randomUUID().slice(0, 8),
        accessLevel: "private",
      },
    })
  ).json();
  const url = "/api/notebooks/" + notebook.id + "/pages";
  async function create(title: string) {
    const response = await page.request.post(url, {
      data: { title, operationId: randomUUID() },
    });
    await expect(response).toBeOK();
    return response.json();
  }
  const first = await create("First chapter"),
    second = await create("Last chapter");
  await page.goto("/notebooks/" + notebook.id + "?page=" + first.id);
  await expect(page.getByText("Synced", { exact: true })).toBeVisible();
  return { url, first, second };
}

authedTest(
  "Офлайн-перенос при конфликте сохраняет новое название другого редактора",
  async ({ page }) => {
    const { first, second, url } = await setup(page);
    await page.getByRole("button", { name: first.title }).click();
    const list = page.getByRole("group", { name: "Pages" });
    const source = list.getByRole("button", { name: second.title });
    const target = list.getByRole("button", { name: first.title });
    await expect(source).toBeVisible();
    const path = "/api/notebook-pages/" + second.id;
    const conflict = page.waitForResponse(
      (response) =>
        response.url().endsWith(path) &&
        response.request().method() === "PATCH" &&
        response.status() === 409,
    );
    await page.context().setOffline(true);
    try {
      await page.getByText("Disconnected", { exact: true }).waitFor();
      await source.dragTo(target);
      await expect
        .poll(() =>
          source.evaluate((button) =>
            parseFloat(button.style.paddingInlineStart),
          ),
        )
        .toBeGreaterThan(12);
      await expect(
        await page.request.patch(path, {
          data: {
            title: "Remote",
            expectedRevision: second.revision,
            operationId: randomUUID(),
          },
        }),
      ).toBeOK();
    } finally {
      await page.context().setOffline(false);
    }
    await conflict;
    await expect
      .poll(async () => {
        const rows = await (await page.request.get(url)).json();
        return rows.find((item: { id: string }) => item.id === second.id);
      })
      .toMatchObject({ title: "Remote", parentId: first.id });
  },
);

authedTest(
  "Вставка таблицы, изменение размеров, поиск и переход через палитру",
  async ({ page }) => {
    await setup(page);
    const editor = page.getByRole("textbox", { name: "Notebook page content" });
    await editor.click();
    await page.keyboard.type("helium helium");
    await page.keyboard.press("Enter");
    await page.getByRole("button", { name: "Insert block" }).click();
    await page.getByRole("menuitem", { name: "Table", exact: true }).click();
    await editor.locator("td").first().click();
    await page.getByRole("button", { name: "Table actions" }).click();
    await page.getByRole("menuitem", { name: "Insert row below" }).click();
    await expect(editor.locator("tr")).toHaveCount(4);
    await page.getByRole("button", { name: "First chapter" }).click();
    await page.getByRole("textbox", { name: "Search pages" }).fill("helium");
    const matches = page
      .getByRole("group", { name: "Pages" })
      .getByRole("button", { name: /helium/ });
    await expect(matches).toHaveCount(2);
    await matches.first().click();
    await page.getByRole("button", { name: "Next match" }).click();
    await expect(page.getByText("2 of 2", { exact: true })).toBeVisible();
    await page.keyboard.press("Control+k");
    await page.getByRole("option", { name: "Last chapter" }).click();
    await expect(
      page.getByRole("heading", { name: "Last chapter" }),
    ).toBeVisible();
  },
);
authedTest(
  "Удалённая страница восстанавливается из списка и снова доступна",
  async ({ page }) => {
    const { second, url } = await setup(page);
    await expect(
      await page.request.delete("/api/notebook-pages/" + second.id, {
        data: { operationId: randomUUID(), expectedRevision: second.revision },
      }),
    ).toBeOK();
    await page.reload();
    await page.getByRole("button", { name: "First chapter" }).click();
    await page.getByRole("button", { name: "Deleted pages" }).click();
    const dialog = page.getByRole("dialog", { name: "Deleted pages" });
    await expect(dialog.getByText(second.title)).toBeVisible();
    await dialog.getByRole("button", { name: "Restore" }).click();
    await expect(dialog.getByText("No deleted pages")).toBeVisible();
    const rows = await (await page.request.get(url)).json();
    expect(rows.at(-1).id).toBe(second.id);
  },
);
authedTest(
  "Удержание ручки пальцем переносит страницу без смены активной",
  async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    const { first, second, url } = await setup(page);
    await page.getByRole("button", { name: "First chapter" }).click();
    const group = page.getByRole("group", { name: "Pages" });
    const start = await group
      .getByRole("button", { name: second.title })
      .boundingBox();
    const end = await group
      .getByRole("button", { name: first.title })
      .boundingBox();
    if (!start || !end) throw new Error("Missing page bounds");
    const cdp = await page.context().newCDPSession(page);
    await cdp.send("Emulation.setTouchEmulationEnabled", { enabled: true });
    await cdp.send("Input.dispatchTouchEvent", {
      type: "touchStart",
      touchPoints: [{ x: start.x + 21, y: start.y + start.height / 2 }],
    });
    await new Promise((resolve) => setTimeout(resolve, 240));
    await cdp.send("Input.dispatchTouchEvent", {
      type: "touchMove",
      touchPoints: [{ x: end.x + 50, y: end.y + end.height / 2 }],
    });
    await cdp.send("Input.dispatchTouchEvent", {
      type: "touchEnd",
      touchPoints: [],
    });
    await expect
      .poll(async () => {
        const rows = await (await page.request.get(url)).json();
        return rows.find((p: { id: string }) => p.id === second.id)?.parentId;
      })
      .toBe(first.id);
    expect(page.url()).toContain(first.id);
  },
);

authedTest("Блоки, ширина текста и выбранный PDF", async ({ page }) => {
  await setup(page);
  const editor = page.getByRole("textbox", { name: "Notebook page content" });
  await editor.click();
  await page.keyboard.type("Alpha");
  await page.keyboard.press("Enter");
  await page.keyboard.type("Beta");
  const handle = page.getByRole("button", { name: "Block actions" });
  await handle.click();
  await page.getByRole("menuitem", { name: "Duplicate", exact: true }).click();
  await expect(editor.locator("p")).toHaveCount(3);
  await handle.dragTo(editor.locator("p").first());
  await expect(editor.locator("p").first()).toHaveText("Beta");
  await page.getByRole("button", { name: "Page settings" }).click();
  await page.getByRole("button", { name: "Wide", exact: true }).click();
  await page.keyboard.press("Escape");
  await page.reload();
  await expect(page.getByText("Synced", { exact: true })).toBeVisible();
  await expect(page.locator("article").first()).toHaveCSS(
    "max-width",
    "1216px",
  );
  await page.keyboard.press("Control+k");
  await page.getByRole("option", { name: "Export PDF", exact: true }).click();
  await page.getByRole("button", { name: "Selected pages" }).click();
  await page.getByRole("checkbox", { name: "Last chapter" }).check();
  const file = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download PDF (2)" }).click();
  const download = await file;
  expect(await download.failure()).toBeNull();
  expect(download.suggestedFilename()).toMatch(/\.pdf$/i);
});

authedTest(
  "Палитра доски доступна по сочетанию клавиш и из настроек без команд PDF",
  async ({ page }) => {
    const workspaceId = await getPersonalWorkspaceId(page.request);
    const created = await page.request.post("/api/boards", {
      data: {
        workspaceId,
        name: "Palette " + randomUUID().slice(0, 8),
        accessLevel: "private",
      },
    });
    await expect(created).toBeOK();
    const data = await created.json();
    await page.goto("/boards/" + (data.board?.id ?? data.id));
    await expect(
      page.getByRole("status", { name: "Connection status" }),
    ).toHaveText("Connected", { timeout: 20000 });
    await page.keyboard.press("Control+k");
    const dialog = page.getByRole("dialog", { name: "Commands" });
    await expect(
      dialog.getByRole("option", { name: "Switch theme" }),
    ).toBeVisible();
    await expect(
      dialog.getByRole("option", { name: "Export PDF" }),
    ).toHaveCount(0);
    await page.keyboard.press("Escape");
    await page
      .getByRole("button", { name: "Preferences", exact: true })
      .click();
    await page.getByRole("button", { name: "Commands", exact: true }).click();
    await expect(
      dialog.getByRole("option", { name: "Create notebook" }),
    ).toBeVisible();
  },
);
