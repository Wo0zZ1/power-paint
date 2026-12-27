import { ServiceUnavailableException } from '@nestjs/common'

import { BoardsClient } from './boards.client'

describe('BoardsClient', () => {
	afterEach(() => jest.restoreAllMocks())

	test('Запрашивает роль области и передаёт userId отдельным параметром', async () => {
		const fetchMock = jest.spyOn(global, 'fetch').mockResolvedValue({
			ok: true,
			status: 200,
			json: async () => ({ accessRole: 'EDITOR' }),
		} as Response)
		const client = new BoardsClient()

		await expect(client.getWorkspaceAccess('workspace-1', 'user 1')).resolves.toBe('EDITOR')
		expect(fetchMock).toHaveBeenCalledWith(
			expect.objectContaining({
				href: 'http://localhost:0/internal/workspaces/workspace-1/access?userId=user+1',
			}),
			expect.objectContaining({ signal: expect.any(AbortSignal) }),
		)
	})

	test('Возвращает NONE для отсутствующей области', async () => {
		jest.spyOn(global, 'fetch').mockResolvedValue({ ok: false, status: 404 } as Response)

		await expect(new BoardsClient().getWorkspaceAccess('missing')).resolves.toBe('NONE')
	})

	test('Не маскирует недоступный boards отсутствием доступа', async () => {
		jest.spyOn(global, 'fetch').mockResolvedValue({ ok: false, status: 503 } as Response)

		await expect(new BoardsClient().getWorkspaceAccess('workspace-1'))
			.rejects.toBeInstanceOf(ServiceUnavailableException)
	})
})
