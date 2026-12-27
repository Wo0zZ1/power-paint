import { expect, type Page } from '@playwright/test'

import { authedTest, getPersonalWorkspaceId } from './fixtures'

async function openNewNotebook(page: Page) {
	const workspaceId = await getPersonalWorkspaceId(page.request)
	const created = await page.request.post('/api/notebooks', {
		data: { name: `Notebook ${Date.now().toString(36)}`, workspaceId, accessLevel: 'private' },
	})
	await expect(created).toBeOK()
	const { notebook } = await created.json()
	await page.goto(`/notebooks/${notebook.id}`, { waitUntil: 'domcontentloaded' })
	await expect(page.getByText('Synced', { exact: true })).toBeVisible()
	return page.getByRole('textbox', { name: 'Notebook page content' })
}

authedTest(
	'Тетрадь синхронизирует правки между клиентами и переживает офлайн-перезагрузку',
	async ({ page, browser }) => {
		const notebookName = `Offline ${Date.now().toString(36)}`
		await page.goto(`/dashboard?q=${encodeURIComponent(notebookName)}`, {
			waitUntil: 'domcontentloaded',
		})
		await page.getByRole('button', { name: 'Create', exact: true }).click()
		await page.getByRole('menuitem', { name: 'Notebook', exact: true }).click()
		const dialog = page.getByRole('dialog', { name: 'Create New Notebook' })
		await dialog.getByRole('textbox', { name: 'Notebook Name' }).fill(notebookName)
		await dialog.getByRole('button', { name: 'Create', exact: true }).click()
		await expect(page).toHaveURL(/\/notebooks\/[0-9a-f-]+\?page=[0-9a-f-]+/i)
		await expect(page.getByText('Synced', { exact: true })).toBeVisible()
		const content = page.getByRole('textbox', { name: 'Notebook page content' })
		const observer = await browser.newContext({
			storageState: await page.context().storageState(),
		})
		try {
			const tab = await observer.newPage()
			await tab.goto(page.url())
			const mirrored = tab.getByRole('textbox', {
				name: 'Notebook page content',
			})
			await content.fill('Shared draft')
			await expect(mirrored).toHaveText('Shared draft')

			await expect
				.poll(() => page.evaluate(async () => Boolean(await caches.match(location.pathname))))
				.toBe(true)
			await page.context().setOffline(true)
			await expect(page.getByText('Disconnected', { exact: true })).toBeVisible()
			await content.press('End')
			await page.keyboard.type(' offline edit')
			await page.reload()
			await expect(content).toHaveText('Shared draft offline edit')

			await page.context().setOffline(false)
			await expect(mirrored).toHaveText('Shared draft offline edit')
		} finally {
			await page.context().setOffline(false)
			await observer.close()
		}
	},
)

authedTest(
	'Именованная версия открывается для чтения и восстанавливает содержимое страницы',
	async ({ page }, testInfo) => {
		const content = await openNewNotebook(page)
		await content.fill('Archived measurement')
		const toggle = page.getByRole('button', {
			name: 'Version history',
			exact: true,
		})
		const history = page.getByRole('region', {
			name: 'Version history',
			exact: true,
		})
		await toggle.click()
		await history.getByRole('textbox', { name: 'Version name' }).fill('First measurement')
		await history.getByRole('button', { name: 'Name current version' }).click()
		const saved = history.getByRole('radio', { name: /First measurement/ })
		await expect(saved).toBeVisible()
		await history.getByRole('button', { name: 'Close history' }).click()

		await content.fill('Updated measurement')
		await toggle.click()
		await saved.click()
		const preview = page.getByRole('region', {
			name: 'Version preview',
			exact: true,
		})
		const snapshot = preview.getByRole('document', { name: 'Version preview' })
		await expect(snapshot).toHaveText('Archived measurement')
		await expect(snapshot).toHaveAttribute('contenteditable', 'false')
		await page.screenshot({
			path: testInfo.outputPath('history-desktop.png'),
			animations: 'disabled',
		})

		const restored = page.waitForResponse(
			response => response.request().method() === 'POST' && response.url().endsWith('/restore'),
		)
		await preview.getByRole('button', { name: 'Restore version' }).click()
		const response = await restored
		expect(response.ok(), `Restore returned HTTP ${response.status()}`).toBe(true)
		await preview.getByRole('button', { name: 'Close version preview' }).click()
		await expect(content).toHaveText('Archived measurement')
	},
)

authedTest(
	'Владелец экспортирует приватную страницу и тетрадь, гость не получает PDF',
	async ({ page, request }) => {
		const content = await openNewNotebook(page)
		await content.fill('Измерение Live PDF')
		const url = new URL(page.url())
		const paths = [
			`/api/notebook-pages/${url.searchParams.get('page')}/export`,
			`/api/notebooks/${url.pathname.split('/').pop()}/export`,
		]
		for (const path of paths) {
			const denied = await request.get(path)
			expect([401, 403, 404]).toContain(denied.status())
			const pdf = await page.request.get(path)
			await expect(pdf).toBeOK()
			expect(pdf.headers()['content-type']).toContain('application/pdf')
			expect((await pdf.body()).subarray(0, 5).toString()).toBe('%PDF-')
		}
	},
)
