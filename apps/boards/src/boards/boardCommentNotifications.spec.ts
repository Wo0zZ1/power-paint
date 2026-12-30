import { BoardsService } from './boards.service'

const boardId = '4d3cc2c1-1b7e-4a62-bf35-c04a93cb0541'
const threadId = '6a70b560-3d62-4b9d-bf27-27e2c03c3495'
const messageId = '9219b1ec-c0c4-4f1b-8b9d-cf00fa889c53'
const actor = '1a50e42e-b91f-45f7-b88f-8b4b1e46824c'
const previous = 'e1009a08-eb03-4a3f-86cb-77db20562f75'
const mentioned = '0d85f7db-e59a-4db3-b1dd-1ec2e30b3e5a'

function setup(accessRole = 'EDITOR') {
	const repository = {
		createCommentNotifications: jest.fn().mockResolvedValue(undefined),
		notifications: jest.fn().mockResolvedValue([]),
		commentNotifications: jest.fn().mockResolvedValue([]),
		readNotice: jest.fn().mockResolvedValue(undefined),
		readCommentNotification: jest.fn().mockResolvedValue(undefined),
	}
	const access = { toBoard: jest.fn().mockResolvedValue('EDITOR') }
	const settings = {
		findMany: jest
			.fn()
			.mockResolvedValue([
				{ userId: previous, replies: false, mentions: true },
			]),
	}
	const prisma = {
		client: {
			workspace: {
				findUnique: jest.fn().mockResolvedValue({
					ownerId: actor,
					members: [],
				}),
			},
			notificationSettings: settings,
		},
	}
	const collab = {
		getCommentContext: jest.fn().mockResolvedValue({
			text: 'Ответ @Анна',
			participantIds: [previous],
		}),
	}
	const members = {
		enrich: jest.fn().mockResolvedValue([
			[
				{ userId: previous, user: { name: 'Иван' } },
				{ userId: mentioned, user: { name: 'Анна' } },
				{ userId: actor, user: { name: 'Автор' } },
			],
		]),
	}
	const service = new BoardsService(
		repository as never,
		access as never,
		members as never,
		prisma as never,
		{} as never,
		collab as never,
	)
	jest.spyOn(service, 'getOne').mockResolvedValue({
		board: {
			id: boardId,
			ownerId: actor,
			workspaceId: 'workspace',
			members: [{ userId: mentioned }],
		},
		accessRole,
	} as never)
	return { service, repository, collab, settings, access }
}

test('Старый запрет ответов сохраняется при создании событий доски', async () => {
	const { service, repository } = setup()

	await service.notifyComment(boardId, { threadId, messageId }, actor)

	expect(repository.createCommentNotifications).toHaveBeenCalledWith(
		boardId,
		threadId,
		messageId,
		new Map([[mentioned, 'mention']]),
	)
})

test('Гость без аккаунта не пишет даже при публичном редактировании доски', async () => {
	const { service, repository, collab } = setup()

	await expect(
		service.notifyComment(boardId, { threadId, messageId }, null as never),
	).rejects.toMatchObject({ status: 403 })
	expect(collab.getCommentContext).not.toHaveBeenCalled()
	expect(repository.createCommentNotifications).not.toHaveBeenCalled()
})

test('Читатель не запрашивает контекст и не создаёт события', async () => {
	const { service, repository, collab } = setup('VIEWER')

	await expect(
		service.notifyComment(boardId, { threadId, messageId }, actor),
	).rejects.toMatchObject({ status: 403 })
	expect(collab.getCommentContext).not.toHaveBeenCalled()
	expect(repository.createCommentNotifications).not.toHaveBeenCalled()
})

test('Лента объединяет события по дате, скрывает недоступные и читает оба типа', async () => {
	const { service, repository, access } = setup()
	repository.notifications.mockResolvedValue([
		{ id: 'account', createdAt: new Date('2026-01-02T00:00:00Z') },
	])
	repository.commentNotifications.mockResolvedValue([
		{
			id: 'comment',
			kind: 'reply',
			boardId,
			threadId,
			createdAt: new Date('2026-01-03T00:00:00Z'),
			readAt: null,
			board: {
				id: boardId,
				name: 'Схема',
				ownerId: actor,
				workspaceId: 'workspace',
				accessLevel: 'private',
			},
		},
		{
			id: 'revoked',
			kind: 'mention',
			boardId: 'revoked-board',
			threadId,
			createdAt: new Date('2026-01-04T00:00:00Z'),
			readAt: null,
			board: {
				id: 'revoked-board',
				name: 'Скрытая',
				ownerId: 'other',
				workspaceId: 'other-workspace',
				accessLevel: 'private',
			},
		},
	])
	access.toBoard.mockImplementation(async (board) =>
		board.id === 'revoked-board' ? 'NONE' : 'EDITOR',
	)

	const result = await service.notifications(actor, [threadId])
	expect(result.map((item) => item.id)).toEqual(['comment', 'account'])
	expect(result[0]).toMatchObject({
		boardId,
		threadId,
		board: { name: 'Схема' },
	})
	expect(repository.commentNotifications).toHaveBeenCalledWith(actor, [
		threadId,
	])

	await service.readNotice(actor, 'comment')
	expect(repository.readNotice).toHaveBeenCalledWith(actor, 'comment')
	expect(repository.readCommentNotification).toHaveBeenCalledWith(
		actor,
		'comment',
	)
})
