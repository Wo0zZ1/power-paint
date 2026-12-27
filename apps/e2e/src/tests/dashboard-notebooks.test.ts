import { expect } from '@playwright/test'

import { authedTest, getPersonalWorkspaceId } from './fixtures'

authedTest(
	'Мобильная главная ищет доски и тетради вместе и фильтрует по типу',
	async ({ page }, testInfo) => {
		const prefix = `Mixed ${Date.now().toString(36)}`
		const notebookName = `${prefix} notebook`
		const boardName = `${prefix} board`
		const workspaceId = await getPersonalWorkspaceId(page.request)
		const board = await page.request.post('/api/boards', {
			data: { name: boardName, workspaceId },
		})
		await expect(board).toBeOK()
		const notebook = await page.request.post('/api/notebooks', {
			data: { name: notebookName, workspaceId },
		})
		await expect(notebook).toBeOK()

		await page.setViewportSize({ width: 390, height: 844 })
		await page.goto(`/dashboard?q=${encodeURIComponent(`${prefix} unmatched`)}`, {
			waitUntil: 'domcontentloaded',
		})
		const search = page.getByRole('textbox', { name: 'Search by name' })
		await search.fill(`  ${prefix.toUpperCase()}  `)
		const recent = page.getByRole('region', { name: 'Recent', exact: true })
		const notebookCard = recent.getByRole('heading', {
			name: notebookName,
			exact: true,
		})
		const boardCard = recent.getByRole('heading', {
			name: boardName,
			exact: true,
		})
		await expect(notebookCard).toBeVisible()
		await expect(boardCard).toBeVisible()

		await page.getByRole('button', { name: 'Filters', exact: true }).click()
		const filters = page.getByRole('dialog', { name: 'Filters' })
		await filters.getByRole('tab', { name: 'Notebooks', exact: true }).click()
		await filters.getByRole('button', { name: 'Apply', exact: true }).click()
		await expect(page).toHaveURL(/type=notebook/)
		await expect(notebookCard).toBeVisible()
		await expect(boardCard).toHaveCount(0)
		await page.screenshot({
			path: testInfo.outputPath('dashboard-mobile.png'),
			animations: 'disabled',
		})

		await search.fill(`${prefix} unmatched`)
		await expect(recent.getByText('No results found', { exact: true })).toBeVisible()
	},
)
