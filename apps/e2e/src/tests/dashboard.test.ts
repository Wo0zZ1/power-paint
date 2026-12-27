import { Page, expect } from '@playwright/test'
import { describe } from 'node:test'
import { authedTest } from './fixtures'

function generateRandomWorkspaceName() {
	return `Workspace ${Math.random().toString(36).substring(2, 8)}`
}

async function createWorkspace(page: Page, name: string) {
	await page.goto('/dashboard')

	await page.getByRole('button', { name: 'Create', exact: true }).click()
	await page.getByRole('menuitem', { name: 'Workspace', exact: true }).click()

	await page.getByRole('textbox', { name: 'Workspace Name' }).click()
	await page.getByRole('textbox', { name: 'Workspace Name' }).fill(name)

	await page.getByRole('button', { name: 'Create' }).click()

	await expect(page).toHaveURL(/\/dashboard\/workspaces\/[a-f0-9-]+/)
	await expect(page.getByRole('heading', { name: name })).toBeVisible()
}

async function getWorkspaceCardByName(page: Page, name: string) {
	return page.getByRole('region', { name: 'Workspaces', exact: true }).getByRole('article').filter({ has: page.getByRole('heading', { name, exact: true }) })
}

function generateRandomBoardName() {
	return `Board ${Math.random().toString(36).substring(2, 8)}`
}

async function createBoard(page: Page, name: string) {
	await page.goto('/dashboard')

	await page.getByRole('button', { name: 'Create', exact: true }).click()
	await page.getByRole('menuitem', { name: 'Board', exact: true }).click()

	await page.getByRole('textbox', { name: 'Board Name' }).click()
	await page.getByRole('textbox', { name: 'Board Name' }).fill(name)

	await page.getByRole('button', { name: 'Create' }).click()

	await expect(page).toHaveURL(/\/boards\/[a-f0-9-]+/)
}

async function getBoardCardByName(page: Page, name: string) {
	return page.getByRole('region', { name: 'Boards', exact: true }).getByRole('article').filter({ has: page.getByRole('heading', { name, exact: true }) })
}

async function searchPublicUserByEmail(page: Page, email: string) {
	const response = await page.request.get(`/api/users?query=${encodeURIComponent(email)}`)
	expect(response.ok()).toBe(true)
	const users: { id: string; name: string }[] = await response.json()
	const user = users.find(candidate => Boolean(candidate.name))
	if (!user) throw new Error('Expected user in search response')
	expect(user).not.toHaveProperty('email')
	return user
}

describe('Dashboard tests', () => {
	authedTest('Успешное создание рабочего пространства', async ({ page }) => {
		const workspaceName = generateRandomWorkspaceName()
		await createWorkspace(page, workspaceName)

		await page.goto('/dashboard')

		const workspaceCard = await getWorkspaceCardByName(page, workspaceName)
		await expect(workspaceCard).toBeVisible()
	})

	authedTest('Успешное удаление рабочего пространства', async ({ page }) => {
		const workspaceName = generateRandomWorkspaceName()
		await createWorkspace(page, workspaceName)

		await page.goto('/dashboard')

		const workspaceCard = await getWorkspaceCardByName(page, workspaceName)

		await workspaceCard
			.getByRole('button', { name: `Actions for ${workspaceName}` })
			.first()
			.click()
		await expect(page.getByRole('menu', { name: `Actions for ${workspaceName}` })).toBeVisible()

		await page.getByRole('menuitem', { name: 'Delete' }).click()

		await expect(page.getByRole('dialog', { name: 'Delete Workspace' })).toBeVisible()
		await expect(page.locator('label')).toContainText(
			`To confirm, enter "${workspaceName}"`,
		)

		await expect(page.getByRole('button', { name: 'Confirm' })).toBeDisabled()

		await page.getByRole('textbox', { name: 'To confirm, enter' }).click()
		await page.getByRole('textbox', { name: 'To confirm, enter' }).fill(workspaceName)

		await expect(page.getByRole('button', { name: 'Confirm' })).not.toBeDisabled()

		await page.getByRole('button', { name: 'Confirm' }).click()

		await expect(page.getByRole('dialog', { name: 'Delete Workspace' })).not.toBeVisible()
		await expect(page.getByRole('heading', { name: 'Dashboard', exact: true })).toBeVisible()
		await expect(workspaceCard).not.toBeVisible()
	})

	authedTest('Успешное изменение имени рабочего пространства', async ({ page }) => {
		const workspaceName1 = generateRandomWorkspaceName()
		const workspaceName2 = generateRandomWorkspaceName()
		await createWorkspace(page, workspaceName1)

		await page.goto('/dashboard')

		const workspaceCard = await getWorkspaceCardByName(page, workspaceName1)

		await workspaceCard
			.getByRole('button', { name: `Actions for ${workspaceName1}` })
			.first()
			.click()
		await expect(page.getByRole('menu', { name: `Actions for ${workspaceName1}` })).toBeVisible()

		await page.getByRole('menuitem', { name: 'Rename' }).click()

		const dialog = page.getByRole('dialog', { name: 'Rename Workspace' })
		await expect(dialog).toBeVisible()

		await expect(page.getByRole('button', { name: 'Rename' })).toBeDisabled()

		await page.getByRole('textbox', { name: 'Workspace Name' }).click()
		await page.getByRole('textbox', { name: 'Workspace Name' }).fill(workspaceName2)

		await expect(page.getByRole('button', { name: 'Rename' })).not.toBeDisabled()

		await page.getByRole('button', { name: 'Rename' }).click()

		await expect(dialog).not.toBeVisible()
		await expect(page.getByRole('heading', { name: 'Dashboard', exact: true })).toBeVisible()
		await expect(workspaceCard).not.toBeVisible()

		const newWorkspaceCard = await getWorkspaceCardByName(page, workspaceName2)
		await expect(newWorkspaceCard).toBeVisible()
	})

	authedTest('Успешное изменение доступа к рабочему пространству', async ({ page }) => {
		const workspaceName = generateRandomWorkspaceName()
		await createWorkspace(page, workspaceName)

		await page.goto('/dashboard')

		const workspaceCard = await getWorkspaceCardByName(page, workspaceName)

		await workspaceCard
			.getByRole('button', { name: `Actions for ${workspaceName}` })
			.first()
			.click()
		await expect(page.getByRole('menu', { name: `Actions for ${workspaceName}` })).toBeVisible()

		await page.getByRole('menuitem', { name: 'Access' }).click()

		const dialog = page.getByRole('dialog', { name: 'Share workspace' })
		await expect(dialog).toBeVisible()

		await expect(page.getByRole('button', { name: 'Save Changes' })).toBeDisabled()

		const url = await page
			.getByText(`${process.env.WEB_URL}/dashboard/workspaces/`)
			.textContent()
		expect(url).toMatch(
			new RegExp(`${process.env.WEB_URL}/dashboard/workspaces/[a-f0-9-]+`),
		)

		await page
			.getByRole('group')
			.filter({ hasText: `${process.env.WEB_URL}/dashboard/workspaces/` })
			.getByRole('button')
			.click()

		const clipboardText = await page.evaluate(() => navigator.clipboard.readText())
		expect(clipboardText).toBe(url)

		await page.getByRole('combobox').filter({ hasText: 'Private' }).click()
		await page.getByRole('option', { name: 'Viewing' }).click()

		await expect(page.getByRole('button', { name: 'Save Changes' })).not.toBeDisabled()

		await page.getByRole('combobox', { name: 'Add team members by username' }).fill('alexey@example.com')

		const listbox = page.getByRole('listbox')
		await expect(listbox).toBeVisible()

		const profile = await searchPublicUserByEmail(page, 'alexey@example.com')
		const user = listbox.getByRole('option').filter({ hasText: profile.name })
		await expect(user).toBeVisible()
		await expect(user).not.toContainText('@')
		const userName = await user.textContent()
		expect(userName).not.toBeNull()
		await user.click()

		const selectedUsers = page.getByRole('list')
		await expect(selectedUsers).toBeVisible()

		const selectedUser = selectedUsers
			.getByRole('listitem')
			.filter({ hasText: userName! })
		await expect(selectedUser).toBeVisible()
		await expect(
			selectedUser.getByRole('combobox').filter({ hasText: 'Viewer' }),
		).toBeVisible()

		await page.getByRole('button', { name: 'Save Changes' }).click()

		await expect(dialog).not.toBeVisible()
	})

	authedTest('Успешное создание доски', async ({ page }) => {
		const boardName = generateRandomBoardName()
		await createBoard(page, boardName)

		await page.goto('/dashboard')

		const boardCard = await getBoardCardByName(page, boardName)
		await expect(boardCard).toBeVisible()
	})

	authedTest('Успешное удаление доски', async ({ page }) => {
		const boardName = generateRandomBoardName()
		await createBoard(page, boardName)

		await page.goto('/dashboard')

		const boardCard = await getBoardCardByName(page, boardName)

		await boardCard.getByRole('button', { name: `Actions for ${boardName}` }).first().click()
		await expect(page.getByRole('menu', { name: `Actions for ${boardName}` })).toBeVisible()

		await page.getByRole('menuitem', { name: 'Delete' }).click()

		await expect(page.getByRole('dialog', { name: 'Delete Board' })).toBeVisible()
		await expect(page.locator('label')).toContainText(`To confirm, enter "${boardName}"`)

		await expect(page.getByRole('button', { name: 'Confirm' })).toBeDisabled()

		await page.getByRole('textbox', { name: 'To confirm, enter' }).click()
		await page.getByRole('textbox', { name: 'To confirm, enter' }).fill(boardName)

		await expect(page.getByRole('button', { name: 'Confirm' })).not.toBeDisabled()

		await page.getByRole('button', { name: 'Confirm' }).click()

		await expect(page.getByRole('dialog', { name: 'Delete Board' })).not.toBeVisible()
		await expect(page.getByRole('heading', { name: 'Dashboard', exact: true })).toBeVisible()
		await expect(boardCard).not.toBeVisible()
	})

	authedTest('Успешное изменение имени доски', async ({ page }) => {
		const boardName1 = generateRandomBoardName()
		const boardName2 = generateRandomBoardName()
		await createBoard(page, boardName1)

		await page.goto('/dashboard')

		const boardCard = await getBoardCardByName(page, boardName1)

		await boardCard.getByRole('button', { name: `Actions for ${boardName1}` }).first().click()
		await expect(page.getByRole('menu', { name: `Actions for ${boardName1}` })).toBeVisible()

		await page.getByRole('menuitem', { name: 'Rename' }).click()

		const dialog = page.getByRole('dialog', { name: 'Rename Board' })
		await expect(dialog).toBeVisible()

		await expect(page.getByRole('button', { name: 'Rename' })).toBeDisabled()

		await page.getByRole('textbox', { name: 'Board Name' }).click()
		await page.getByRole('textbox', { name: 'Board Name' }).fill(boardName2)

		await expect(page.getByRole('button', { name: 'Rename' })).not.toBeDisabled()

		await page.getByRole('button', { name: 'Rename' }).click()

		await expect(dialog).not.toBeVisible()
		await expect(page.getByRole('heading', { name: 'Dashboard', exact: true })).toBeVisible()
		await expect(boardCard).not.toBeVisible()

		const newBoardCard = await getBoardCardByName(page, boardName2)
		await expect(newBoardCard).toBeVisible()
	})

	authedTest('Успешное изменение доступа к доске', async ({ page }) => {
		const boardName = generateRandomBoardName()
		await createBoard(page, boardName)

		await page.goto('/dashboard')

		const boardCard = await getBoardCardByName(page, boardName)

		await boardCard.getByRole('button', { name: `Actions for ${boardName}` }).first().click()
		await expect(page.getByRole('menu', { name: `Actions for ${boardName}` })).toBeVisible()

		await page.getByRole('menuitem', { name: 'Access' }).click()

		const dialog = page.getByRole('dialog', { name: 'Share board' })
		await expect(dialog).toBeVisible()

		await expect(page.getByRole('button', { name: 'Save Changes' })).toBeDisabled()

		const url = await page.getByText(`${process.env.WEB_URL}/boards/`).textContent()
		expect(url).toMatch(new RegExp(`${process.env.WEB_URL}/boards/[a-f0-9-]+`))

		await page
			.getByRole('group')
			.filter({ hasText: `${process.env.WEB_URL}/boards/` })
			.getByRole('button')
			.click()

		const clipboardText = await page.evaluate(() => navigator.clipboard.readText())
		expect(clipboardText).toBe(url)

		await page.getByRole('combobox').filter({ hasText: 'Private' }).click()
		await page.getByRole('option', { name: 'Viewing' }).click()

		await expect(page.getByRole('button', { name: 'Save Changes' })).not.toBeDisabled()

		await page.getByRole('combobox', { name: 'Add team members by username' }).fill('alexey@example.com')

		const listbox = page.getByRole('listbox')
		await expect(listbox).toBeVisible()

		const profile = await searchPublicUserByEmail(page, 'alexey@example.com')
		const user = listbox.getByRole('option').filter({ hasText: profile.name })
		await expect(user).toBeVisible()
		await expect(user).not.toContainText('@')
		const userName = await user.textContent()
		expect(userName).not.toBeNull()
		await user.click()

		const selectedUsers = page.getByRole('list')
		await expect(selectedUsers).toBeVisible()

		const selectedUser = selectedUsers
			.getByRole('listitem')
			.filter({ hasText: userName! })
		await expect(selectedUser).toBeVisible()
		await expect(
			selectedUser.getByRole('combobox').filter({ hasText: 'Viewer' }),
		).toBeVisible()

		await page.getByRole('button', { name: 'Save Changes' }).click()

		await expect(dialog).not.toBeVisible()
	})
})
