import { NotificationsController } from './notifications.controller'

const recipient = 'recipient'
const first = {
	id: 'first',
	pageId: 'first-page',
	page: { title: 'Первая', notebookId: 'notebook' },
}
const revoked = {
	id: 'revoked',
	pageId: 'revoked-page',
	page: { title: 'Закрытая', notebookId: 'revoked-notebook' },
}
const second = {
	id: 'second',
	pageId: 'second-page',
	page: { title: 'Вторая', notebookId: 'notebook' },
}

function setup() {
	const findMany = jest.fn().mockResolvedValue([first, revoked, second])
	const getAccess = jest.fn(async (pageId: string) =>
		pageId === revoked.pageId ? 'NONE' : 'VIEWER',
	)
	const api = new NotificationsController(
		{ client: { commentNotification: { findMany } } } as never,
		{ getAccess } as never,
		{} as never,
		{} as never,
		{} as never,
		{} as never,
	)
	return { api, findMany, getAccess }
}

test('Сохраняет порядок, скрывает отозванный доступ и проверяет каждую тетрадь один раз', async () => {
	const { api, getAccess } = setup()

	await expect(api.list(recipient)).resolves.toEqual([first, second])
	expect(getAccess).toHaveBeenCalledTimes(2)
	expect(getAccess).toHaveBeenNthCalledWith(1, first.pageId, recipient)
	expect(getAccess).toHaveBeenNthCalledWith(2, revoked.pageId, recipient)
})

test('Ограничивает выборку получателем и активными страницами', async () => {
	const { api, findMany } = setup()

	await api.list(recipient)

	expect(findMany).toHaveBeenCalledWith(
		expect.objectContaining({
			where: { recipientId: recipient, page: { deletedAt: null } },
		}),
	)
})
