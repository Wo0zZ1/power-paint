import { randomUUID } from "node:crypto";
import {
  expect,
  type APIRequestContext,
  type Locator,
  type Page,
} from "@playwright/test";

import { authedTest } from "./fixtures";

interface PageRow {
  id: string;
  title: string;
  parentId?: string | null;
  position: number;
  revision: number;
}

const REQUEST_TIMEOUT = 25_000;

async function personalWorkspaceId(request: APIRequestContext) {
  const response = await request.get(
    "/api/workspaces?manageable=true&limit=100",
    {
      timeout: REQUEST_TIMEOUT,
    },
  );
  await expect(response).toBeOK();
  const { items }: { items: { workspace: { id: string; type: string } }[] } =
    await response.json();
  const personal = items.find(({ workspace }) => workspace.type === "personal");
  if (!personal) throw new Error("Test account has no personal workspace");
  return personal.workspace.id;
}

async function createPages(
  request: APIRequestContext,
  titles: string[],
  accessLevel = "private",
) {
  const workspaceId = await personalWorkspaceId(request);
  const created = await request.post("/api/notebooks", {
    data: {
      name: `DnD ${Date.now().toString(36)} ${randomUUID().slice(0, 4)}`,
      workspaceId,
      accessLevel,
    },
    timeout: REQUEST_TIMEOUT,
  });
  expect(created.ok(), `Create notebook failed: ${created.status()}`).toBe(
    true,
  );
  const { notebook } = await created.json();

  const initial = await request.get(`/api/notebooks/${notebook.id}/pages`, {
    timeout: REQUEST_TIMEOUT,
  });
  expect(initial.ok()).toBe(true);
  const basePages: PageRow[] = await initial.json();

  const pages: PageRow[] = [];
  for (const title of titles) {
    const response = await request.post(`/api/notebooks/${notebook.id}/pages`, {
      data: { title, operationId: randomUUID() },
      timeout: REQUEST_TIMEOUT,
    });
    expect(
      response.ok(),
      `Create page ${title} failed: ${response.status()}`,
    ).toBe(true);
    pages.push(await response.json());
  }
  return { notebookId: notebook.id as string, pages, basePages };
}

async function serverPages(
  request: APIRequestContext,
  notebookId: string,
): Promise<PageRow[]> {
  const response = await request.get(`/api/notebooks/${notebookId}/pages`, {
    timeout: REQUEST_TIMEOUT,
  });
  expect(response.ok()).toBe(true);
  return response.json();
}

function rowLocator(group: Locator, pageId: string) {
  return group.locator(`[data-page-id="${pageId}"]`);
}

async function renderedIds(group: Locator): Promise<string[]> {
  return group
    .locator("[data-page-id]")
    .evaluateAll((nodes) =>
      nodes.map((node) => node.getAttribute("data-page-id") as string),
    );
}

async function leftPadding(row: Locator) {
  return row
    .locator("button")
    .evaluate((button) => parseFloat(button.style.paddingInlineStart || "0"));
}

async function dragOnto(
  page: Page,
  source: Locator,
  target: Locator,
  ratioY: number,
  onHover?: () => Promise<void>,
) {
  const sb = await source.boundingBox();
  const tb = await target.boundingBox();
  if (!sb || !tb) throw new Error("Drag row has no bounding box");
  const sx = sb.x + Math.min(sb.width / 2, 140);
  const sy = sb.y + sb.height / 2;
  const tx = tb.x + Math.min(tb.width / 2, 140);
  const ty = tb.y + tb.height * ratioY;

  await page.mouse.move(sx, sy);
  await page.mouse.down();
  await page.mouse.move(sx + 6, sy + 6, { steps: 4 });
  await page.mouse.move(tx, ty, { steps: 16 });
  if (onHover) await onHover();
  await page.mouse.up();
}

const pagesGroup = (page: Page) =>
  page.getByRole("group", { name: "Pages", exact: true });
const pill = (page: Page, title: string) =>
  page.locator("header").getByRole("button", { name: title, exact: true });

authedTest(
  "Владелец перетаскивает страницы: вложение, перенос в корень, запрет цикла и сохранение после reload",
  async ({ page }, testInfo) => {
    const { notebookId, pages } = await createPages(page.request, [
      "DnD Alpha",
      "DnD Beta",
      "DnD Gamma",
    ]);
    const [alpha, beta, gamma] = pages;
    const shotDir =
      process.env.DND_SCREENSHOT_DIR || testInfo.outputPath("shots");

    await page.goto(`/notebooks/${notebookId}?page=${alpha.id}`, {
      waitUntil: "domcontentloaded",
    });
    await expect(page.getByText("Synced", { exact: true })).toBeVisible();
    await pill(page, alpha.title).click();
    const group = pagesGroup(page);
    await expect(group).toBeVisible();

    await dragOnto(
      page,
      rowLocator(group, beta.id),
      rowLocator(group, alpha.id),
      0.5,
      async () => {
        await expect(rowLocator(group, alpha.id)).toHaveAttribute(
          "data-drop-placement",
          "inside",
        );
        await page.screenshot({ path: `${shotDir}/dnd-hover-inside.png` });
      },
    );
    await expect
      .poll(
        async () =>
          (await serverPages(page.request, notebookId)).find(
            (p) => p.id === beta.id,
          )?.parentId,
        { timeout: 20_000 },
      )
      .toBe(alpha.id);
    await expect
      .poll(async () => {
        const ids = await renderedIds(group);
        return ids.indexOf(beta.id) - ids.indexOf(alpha.id);
      })
      .toBe(1);
    expect(await leftPadding(rowLocator(group, beta.id))).toBeGreaterThan(
      await leftPadding(rowLocator(group, alpha.id)),
    );
    expect(new URL(page.url()).searchParams.get("page")).toBe(alpha.id);

    await dragOnto(
      page,
      rowLocator(group, beta.id),
      rowLocator(group, alpha.id),
      0.12,
      async () => {
        await expect(rowLocator(group, alpha.id)).toHaveAttribute(
          "data-drop-placement",
          "before",
        );
        await page.screenshot({ path: `${shotDir}/dnd-hover-before.png` });
      },
    );
    await expect
      .poll(
        async () =>
          (await serverPages(page.request, notebookId)).find(
            (p) => p.id === beta.id,
          )?.parentId,
        { timeout: 20_000 },
      )
      .toBeNull();
    await expect
      .poll(async () => {
        const ids = await renderedIds(group);
        return ids.indexOf(alpha.id) - ids.indexOf(beta.id);
      })
      .toBe(1);

    await dragOnto(
      page,
      rowLocator(group, gamma.id),
      rowLocator(group, alpha.id),
      0.5,
    );
    await expect
      .poll(
        async () =>
          (await serverPages(page.request, notebookId)).find(
            (p) => p.id === gamma.id,
          )?.parentId,
        { timeout: 20_000 },
      )
      .toBe(alpha.id);

    let forbiddenCalls = 0;
    const countWrites = (request: { method(): string; url(): string }) => {
      const method = request.method();
      if (
        (method === "PATCH" &&
          request.url().includes("/api/notebook-pages/")) ||
        (method === "POST" && request.url().endsWith("/pages/reorder"))
      )
        forbiddenCalls++;
    };
    page.on("request", countWrites);
    await dragOnto(
      page,
      rowLocator(group, alpha.id),
      rowLocator(group, gamma.id),
      0.5,
    );
    page.off("request", countWrites);

    expect(forbiddenCalls).toBe(0);
    expect(
      (await serverPages(page.request, notebookId)).find(
        (p) => p.id === gamma.id,
      )?.parentId,
    ).toBe(alpha.id);
    await expect(group.locator("..").getByRole("alert")).toHaveCount(0);
    await page.screenshot({ path: `${shotDir}/dnd-tree-online.png` });

    await page.keyboard.press("Escape");
    await page.reload({ waitUntil: "domcontentloaded" });
    await expect(page.getByText("Synced", { exact: true })).toBeVisible();
    await pill(page, alpha.title).click();
    await expect
      .poll(async () => {
        const ids = await renderedIds(pagesGroup(page));
        return ids.indexOf(gamma.id) - ids.indexOf(alpha.id);
      })
      .toBe(1);
    await page.screenshot({ path: `${shotDir}/dnd-tree-after-reload.png` });
  },
);

authedTest(
  "Офлайн-перетаскивание переживает перезагрузку и синхронизируется с сервером после возврата сети",
  async ({ page }, testInfo) => {
    const { notebookId, pages } = await createPages(page.request, [
      "Offline One",
      "Offline Two",
    ]);
    const [one, two] = pages;
    const shotDir =
      process.env.DND_SCREENSHOT_DIR || testInfo.outputPath("shots");

    await page.goto(`/notebooks/${notebookId}?page=${one.id}`, {
      waitUntil: "domcontentloaded",
    });
    await expect(page.getByText("Synced", { exact: true })).toBeVisible();
    await expect
      .poll(() =>
        page.evaluate(async () =>
          Boolean(await caches.match(location.pathname)),
        ),
      )
      .toBe(true);
    await pill(page, one.title).click();
    await expect(rowLocator(pagesGroup(page), two.id)).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(pagesGroup(page)).toHaveCount(0);

    try {
      await page.context().setOffline(true);
      await expect(
        page.getByText("Disconnected", { exact: true }),
      ).toBeVisible();
      await pill(page, one.title).click();
      const group = pagesGroup(page);
      await expect(rowLocator(group, two.id)).toHaveAttribute(
        "draggable",
        "true",
      );

      await dragOnto(
        page,
        rowLocator(group, two.id),
        rowLocator(group, one.id),
        0.5,
      );
      await expect
        .poll(async () => {
          const ids = await renderedIds(group);
          return ids.indexOf(two.id) - ids.indexOf(one.id);
        })
        .toBe(1);
      expect(await leftPadding(rowLocator(group, two.id))).toBeGreaterThan(
        await leftPadding(rowLocator(group, one.id)),
      );
      await page.screenshot({ path: `${shotDir}/dnd-offline-applied.png` });

      await page.keyboard.press("Escape");
      await page.reload({ waitUntil: "domcontentloaded" });
      await pill(page, one.title).click();
      await expect
        .poll(async () => {
          const ids = await renderedIds(pagesGroup(page));
          return ids.indexOf(two.id) - ids.indexOf(one.id);
        })
        .toBe(1);
      await page.screenshot({
        path: `${shotDir}/dnd-offline-after-reload.png`,
      });
    } finally {
      await page.context().setOffline(false);
    }

    await expect
      .poll(
        async () =>
          (await serverPages(page.request, notebookId)).find(
            (p) => p.id === two.id,
          )?.parentId,
        {
          timeout: 20_000,
        },
      )
      .toBe(one.id);
  },
);

authedTest(
  "Гость-viewer видит дерево страниц без перетаскивания и кнопок редактирования",
  async ({ page, browser }, testInfo) => {
    const { notebookId, pages } = await createPages(
      page.request,
      ["Pub First", "Pub Second"],
      "public_view",
    );
    const [first] = pages;
    const shotDir =
      process.env.DND_SCREENSHOT_DIR || testInfo.outputPath("shots");
    const guest = await browser.newContext();
    try {
      const tab = await guest.newPage();
      await tab.goto(`/notebooks/${notebookId}?page=${first.id}`, {
        waitUntil: "domcontentloaded",
      });
      await expect(tab.getByText("Synced", { exact: true })).toBeVisible();
      await pill(tab, first.title).click();
      const group = pagesGroup(tab);
      await expect(group).toBeVisible();
      const draggableFlags = await group
        .locator("[data-page-id]")
        .evaluateAll((nodes) =>
          nodes.map((node) => node.getAttribute("draggable")),
        );
      expect(draggableFlags.length).toBeGreaterThan(0);
      expect(draggableFlags.every((value) => value === "false")).toBe(true);
      await expect(
        tab.getByRole("button", { name: "Page settings", exact: true }),
      ).toHaveCount(0);
      await expect(
        tab.getByRole("button", { name: "New page", exact: true }),
      ).toHaveCount(0);
      await tab.screenshot({ path: `${shotDir}/dnd-viewer-list.png` });
    } finally {
      await guest.close();
    }
  },
);
