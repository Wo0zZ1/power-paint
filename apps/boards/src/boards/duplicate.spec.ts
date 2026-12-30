import { BoardsService } from './boards.service'
test('запрещает копию в недоступную область до записи содержимого', async () => {
	const boards = { create: jest.fn() }
	const service = new BoardsService(
		boards as never,
		{ toWorkspace: async () => 'VIEWER' } as never,
		{} as never,
		{ client: { workspace: { findUnique: async () => ({}) } } } as never,
		{} as never,
		{} as never,
	)
	jest.spyOn(service, 'getOne').mockResolvedValue({} as never)
	await expect(
		service.duplicate(
			'source',
			{ workspaceId: 'target', name: 'Copy' },
			'actor',
		),
	).rejects.toMatchObject({ status: 403 })
	expect(boards.create).not.toHaveBeenCalled()
})
