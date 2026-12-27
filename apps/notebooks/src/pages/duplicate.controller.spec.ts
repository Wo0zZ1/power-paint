import * as Y from 'yjs'
import { copyPage, DuplicateController } from './duplicate.controller'

test('Зависшая копия не публикуется после начала срока проверки в Collab', async () => {
	const transaction = jest.fn()
	const api = new DuplicateController(
		{ client: { $transaction: transaction, attachment: { findMany: async () => [] } } } as never,
		{ list: async () => [{ id: 'page' }] } as never,
		{ getWorkspaceAccess: async () => 'OWNER' } as never,
		{
			getState: async () => new Uint8Array([0, 0]),
			seedCopy: async () => jest.advanceTimersByTime(24 * 60 * 60 * 1000),
		} as never,
	)
	jest.useFakeTimers()
	try {
		await expect(api.duplicate('source', { workspaceId: 'target', name: 'Copy' }, 'owner'))
			.rejects.toMatchObject({ status: 503 })
		expect(transaction).not.toHaveBeenCalled()
	} finally {
		jest.useRealTimers()
	}
})
test('копирует содержимое и переназначает файлы без комментариев и чужих вложений', () => {
	const source = new Y.Doc()
	for (const pageId of ['old', 'foreign']) {
		const image = new Y.XmlElement('notebookImage')
		image.setAttribute('attachmentId', 'file')
		image.setAttribute('pageId', pageId)
		source.getXmlFragment('content').push([image])
	}
	source.getMap('comments').set('secret', 'comment')
	const { state, attachments } = copyPage(
		Y.encodeStateAsUpdate(source),
		'old',
		'new',
		[{ id: 'file', providerFileKey: 'asset' } as never],
	)
	const copy = new Y.Doc()
	Y.applyUpdate(copy, state)
	const content = copy.getXmlFragment('content')
	expect(copy.getMap('comments').size).toBe(0)
	expect(attachments).toHaveLength(1)
	expect(attachments[0].id).not.toBe('file')
	expect((content.get(0) as Y.XmlElement).getAttributes()).toMatchObject({
		pageId: 'new',
		attachmentId: attachments[0].id,
	})
	expect(content.length).toBe(1)
})
