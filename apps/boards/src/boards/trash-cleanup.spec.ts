import { BoardTrashCleanup } from './trash-cleanup'

jest.mock('../config', () => ({
	CONFIG: {
		COLLAB_INTERNAL_TOKEN: 'test',
		COLLAB_SERVICE_URL: 'http://collab.test',
	},
}))

afterEach(() => {
	jest.restoreAllMocks()
	jest.useRealTimers()
})

test('удаляет старые действия без новых событий и без заданий корзины', async () => {
	jest.useFakeTimers().setSystemTime(new Date('2026-12-31T12:00Z'))
	const deleteMany = jest.fn()
	const client = {
		workspaceActivity: { deleteMany },
		$executeRaw: jest.fn(),
		$queryRaw: jest.fn().mockResolvedValue([]),
	}
	await new BoardTrashCleanup({ client } as never).run()
	expect(deleteMany).toHaveBeenCalledWith({
		where: { createdAt: { lt: new Date('2026-12-01T12:00Z') } },
		limit: 500,
	})
})

test('при сбое Collab снимает только подтверждённое задание и завершает второе при повторе', async () => {
	const deleteMany = jest.fn()
	const client = {
		workspaceActivity: { deleteMany: jest.fn() },
		boardCleanup: { deleteMany },
		$executeRaw: jest.fn(),
		$queryRaw: jest
			.fn()
			.mockResolvedValueOnce([{ id: 'ok' }, { id: 'retry' }])
			.mockResolvedValueOnce([{ id: 'retry' }]),
	}
	const fetchMock = jest
		.spyOn(globalThis, 'fetch')
		.mockResolvedValueOnce(new Response(null, { status: 204 }))
		.mockResolvedValueOnce(new Response(null, { status: 503 }))
		.mockResolvedValueOnce(new Response(null, { status: 204 }))
	const worker = new BoardTrashCleanup({ client } as never)
	await expect(worker.run()).rejects.toThrow('Pending board cleanup')
	expect(deleteMany).toHaveBeenCalledTimes(1)
	expect(deleteMany).toHaveBeenCalledWith({ where: { id: 'ok' } })
	await worker.run()
	expect(fetchMock).toHaveBeenCalledTimes(3)
	expect(deleteMany).toHaveBeenLastCalledWith({ where: { id: 'retry' } })
})
