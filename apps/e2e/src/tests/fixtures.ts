import { expect, test, type APIRequestContext } from '@playwright/test'
import path from 'node:path'

const authFile = path.join(__dirname, '../../playwright/.auth/user1.json')

export async function getPersonalWorkspaceId(request: APIRequestContext) {
	const response = await request.get('/api/workspaces?manageable=true&limit=100')
	await expect(response).toBeOK()
	const { items }: { items: { workspace: { id: string; type: string } }[] } = await response.json()
	const personal = items.find(({ workspace }) => workspace.type === 'personal')
	if (!personal) throw new Error('Test account has no personal workspace')
	return personal.workspace.id
}

export const authedTest = test.extend({
	page: async ({ browser }, use) => {
		const context = await browser.newContext({ storageState: authFile })
		const page = await context.newPage()

		await use(page)

		await page.close()
		await context.close()
	},
})
