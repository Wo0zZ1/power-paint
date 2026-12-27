import { randomUUID } from 'node:crypto'
import * as Y from 'yjs'
import { NotificationsController } from './notifications.controller'

const actor = randomUUID(),
	inherited = randomUUID(),
	other = randomUUID(),
	third = randomUUID(),
	threadId = randomUUID(),
	messageId = randomUUID(),
	pageId = randomUUID()
function setup(ownerName = 'Антон', text = '@Анна, готово') {
	const doc = new Y.Doc()
	doc.getMap('comments').set(threadId, {
		pageId,
		messages: [
			{ author: { id: other } },
			{ author: { id: third } },
			{ author: { id: actor }, id: messageId, text },
		],
	})
	const createMany = jest.fn(),
		updateMany = jest.fn()
	const getState = jest.fn().mockResolvedValue(Y.encodeStateAsUpdate(doc))
	const settings = {
		findMany: jest.fn().mockResolvedValue([]),
		findUnique: jest.fn().mockResolvedValue(null),
		upsert: jest.fn(),
	}
	const db = {
		notificationSettings: settings,
		commentNotification: {
			createMany,
			updateMany,
			findMany: async () => [
				{ id: 'hidden', pageId: 'denied', page: { notebookId: 'revoked' } },
				{ id: 'seen', pageId, page: { notebookId: 'book' } },
			],
		},
	}
	const pages = {
		getOne: jest.fn().mockResolvedValue({
			page: { notebookId: 'book' },
			accessRole: 'EDITOR',
		}),
		getAccess: jest.fn(async (id: string) =>
			id === 'denied' ? 'NONE' : 'VIEWER',
		),
	}
	const notebooks = {
		getOne: async () => ({
			notebook: {
				workspaceId: 'workspace',
				ownerId: third,
				members: [{ userId: other, user: { name: 'Анна' } }],
			},
		}),
	}
	const users = { getMany: async (ids: string[]) => new Map(ids.map(id => [id, { name: id === third ? ownerName : id === actor ? 'Иван' : 'Олег' }])) }
	const boards = { workspaceParticipants: jest.fn().mockResolvedValue([]) }
	const api = new NotificationsController(
		{ client: db } as never,
		pages as never,
		notebooks as never,
		{ getState } as never,
		users as never,
		boards as never,
	)
	return { api, pages, createMany, updateMany, getState, boards, settings }
}

test('Отключение упоминаний не отключает ответы других участников', async () => {
	const { api, settings, createMany } = setup()
	settings.findMany.mockResolvedValue([{ userId: other, mentions: false, replies: true }])
	await api.publish(pageId, { threadId, messageId }, actor)
	expect(createMany.mock.calls[0][0].data).toEqual([
		expect.objectContaining({ recipientId: third, kind: 'reply' }),
	])
})

test('Настройки по умолчанию включены и изменяются только для текущего участника', async () => {
	const { api, settings } = setup()
	expect(await api.preferences(actor)).toEqual({ mentions: true, replies: true })
	await api.setPreferences(actor, { mentions: true, replies: false })
	expect(settings.upsert).toHaveBeenCalledWith(expect.objectContaining({
		where: { userId: actor }, update: { mentions: true, replies: false },
	}))
})

test('Упоминание получает участник области без прямого доступа к тетради', async () => {
	const { api, boards, createMany } = setup('Антон', '@Олег')
	boards.workspaceParticipants.mockResolvedValue([actor, inherited, other, third])
	await api.publish(pageId, { threadId, messageId }, actor)
	expect(boards.workspaceParticipants).toHaveBeenCalledWith('workspace')
	expect(createMany.mock.calls[0][0].data).toContainEqual(
		expect.objectContaining({ recipientId: inherited, kind: 'mention' }),
	)
})

test('Подсказки исключают автора и совпадающие имена, читателю недоступны', async () => {
	const { api, pages, boards } = setup('Анна')
	boards.workspaceParticipants.mockResolvedValue([actor, inherited])
	expect(await api.mentions(pageId, actor)).toEqual([{ id: inherited, name: 'Олег' }])
	pages.getOne.mockResolvedValueOnce({ accessRole: 'VIEWER' })
	await expect(api.mentions(pageId, actor)).rejects.toMatchObject({ status: 403 })
})

test('Подсказки не раскрывают закрытую область приглашённому в тетрадь', async () => {
	const { api, boards } = setup()
	boards.workspaceParticipants.mockResolvedValue([inherited])
	const choices = await api.mentions(pageId, actor)
	expect(choices.map(item => item.id)).toEqual(expect.arrayContaining([other, third]))
	expect(choices).not.toContainEqual(expect.objectContaining({ id: inherited }))
})

test('Полное имя не упоминает одновременно участника с коротким именем', async () => {
	const { api, createMany } = setup('Анна Орлова', '@Анна Орлова, готово')
	await api.publish(pageId, { threadId, messageId }, actor)
	expect(createMany.mock.calls[0][0].data).toEqual(
		expect.arrayContaining([
			expect.objectContaining({ recipientId: other, kind: 'reply' }),
			expect.objectContaining({ recipientId: third, kind: 'mention' }),
		]),
	)
})

test('Неоднозначное имя не превращает ответы в персональные упоминания', async () => {
	const { api, createMany } = setup('АННА')
	await api.publish(pageId, { threadId, messageId }, actor)
	expect(
		createMany.mock.calls[0][0].data.map((row: { kind: string }) => row.kind),
	).toEqual(['reply', 'reply'])
})
test('упоминание приоритетнее ответа, автор исключён, повторная доставка безопасна', async () => {
	const { api, createMany } = setup()
	await api.publish(pageId, { threadId, messageId }, actor)
	expect(createMany).toHaveBeenCalledWith({
		skipDuplicates: true,
		data: expect.arrayContaining([
			expect.objectContaining({ recipientId: other, kind: 'mention' }),
			expect.objectContaining({ recipientId: third, kind: 'reply' }),
		]),
	})
	expect(createMany.mock.calls[0][0].data).toHaveLength(2)
})
test('читатель не отправляет уведомления, редактор не выдаёт чужое сообщение за своё', async () => {
	const { api, pages, getState, createMany } = setup()
	pages.getOne.mockResolvedValueOnce({ accessRole: 'VIEWER' })
	await expect(
		api.publish(pageId, { threadId, messageId }, actor),
	).rejects.toMatchObject({ status: 403 })
	expect(getState).not.toHaveBeenCalled()
	await expect(
		api.publish(pageId, { threadId, messageId }, other),
	).rejects.toMatchObject({ status: 403 })
	expect(createMany).not.toHaveBeenCalled()
})
test('отзыв доступа скрывает событие, прочтение ограничено получателем', async () => {
	const { api, updateMany } = setup()
	expect(await api.list(other)).toEqual([
		expect.objectContaining({ id: 'seen' }),
	])
	await api.read(messageId, other)
	expect(updateMany).toHaveBeenCalledWith(
		expect.objectContaining({
			where: { id: messageId, recipientId: other, readAt: null },
		}),
	)
})
