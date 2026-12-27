import {
	createNotebookSchema,
	updateNotebookSchema,
} from '@power-paint/contracts'

const workspaceId = '00000000-0000-4000-8000-000000000001'
const firstUserId = '00000000-0000-4000-8000-000000000002'
const secondUserId = '00000000-0000-4000-8000-000000000003'

describe('Notebook contracts', () => {
	test('Принимает имя длиной от 3 до 25 символов', () => {
		expect(createNotebookSchema.safeParse({ name: 'abc', workspaceId }).success).toBe(true)
		expect(createNotebookSchema.safeParse({ name: 'ab', workspaceId }).success).toBe(false)
		expect(createNotebookSchema.safeParse({ name: 'a'.repeat(26), workspaceId }).success).toBe(false)
	})

	test('Отклоняет повторного участника', () => {
		const result = updateNotebookSchema.safeParse({
			members: [
				{ userId: firstUserId, role: 'editor' },
				{ userId: firstUserId, role: 'viewer' },
			],
		})

		expect(result.success).toBe(false)
	})

	test('Принимает разных участников', () => {
		const result = updateNotebookSchema.safeParse({
			members: [
				{ userId: firstUserId, role: 'editor' },
				{ userId: secondUserId, role: 'viewer' },
			],
		})

		expect(result.success).toBe(true)
	})
})
