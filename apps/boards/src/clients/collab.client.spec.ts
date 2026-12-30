jest.mock('../config', () => ({
	CONFIG: {
		COLLAB_SERVICE_URL: 'http://collab.test',
		COLLAB_INTERNAL_TOKEN: 'test-token',
	},
}))

import { ConflictException } from '@nestjs/common'

import { CollabClient } from './collab.client'

const boardId = '4d3cc2c1-1b7e-4a62-bf35-c04a93cb0541'
const threadId = '6a70b560-3d62-4b9d-bf27-27e2c03c3495'
const messageId = '9219b1ec-c0c4-4f1b-8b9d-cf00fa889c53'
const actor = '1a50e42e-b91f-45f7-b88f-8b4b1e46824c'
const originalFetch = global.fetch

afterEach(() => {
	global.fetch = originalFetch
})

test('Internal client передаёт идентификаторы и валидирует контекст комментария', async () => {
	const send = jest.fn().mockResolvedValue({
		ok: true,
		json: async () => ({
			text: 'Ответ',
			participantIds: ['e1009a08-eb03-4a3f-86cb-77db20562f75'],
		}),
	})
	global.fetch = send

	await expect(
		new CollabClient().getCommentContext(
			boardId,
			{ threadId, messageId },
			actor,
		),
	).resolves.toEqual({
		text: 'Ответ',
		participantIds: ['e1009a08-eb03-4a3f-86cb-77db20562f75'],
	})
	const [url, init] = send.mock.calls[0]
	expect(String(url)).toContain(`/internal/documents/${boardId}/comment`)
	expect(init.headers).toMatchObject({
		'x-thread-id': threadId,
		'x-message-id': messageId,
		'x-user-id': actor,
	})
})

test('Internal client сохраняет 403 и 409, а битый ответ превращает в 503', async () => {
	const client = new CollabClient()
	global.fetch = jest.fn().mockResolvedValue({ status: 403, ok: false })
	await expect(
		client.getCommentContext(boardId, { threadId, messageId }, actor),
	).rejects.toMatchObject({ status: 403 })

	global.fetch = jest.fn().mockResolvedValue({ status: 409, ok: false })
	await expect(
		client.getCommentContext(boardId, { threadId, messageId }, actor),
	).rejects.toBeInstanceOf(ConflictException)

	global.fetch = jest.fn().mockResolvedValue({
		status: 200,
		ok: true,
		json: async () => ({ text: null }),
	})
	await expect(
		client.getCommentContext(boardId, { threadId, messageId }, actor),
	).rejects.toMatchObject({ status: 503 })
})
