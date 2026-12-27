import { ForbiddenException } from '@nestjs/common'
import * as Y from 'yjs'
import { PageSearchController } from './page-search.controller'

const pages = { list: jest.fn() }
const collab = { getState: jest.fn() }
const search = new PageSearchController(pages as never, collab as never)
beforeEach(() => jest.resetAllMocks())

test('Продолжает поиск после пустой порции и ищет спецсимволы буквально', async () => {
	const ids = Array.from({ length: 13 }, () => crypto.randomUUID())
	pages.list.mockResolvedValue(ids.map(id => ({ id, title: 'Chapter' })))
	const doc = new Y.Doc()
	const text = new Y.XmlText()
	doc.getXmlFragment('content').push([text])
	text.insert(0, 'abc')
	collab.getState.mockResolvedValue(Y.encodeStateAsUpdate(doc))
	const first = await search.find('book', { q: '.*' })
	expect(first).toEqual({ items: [], nextCursor: ids[11] })
	text.insert(3, '.*')
	collab.getState.mockResolvedValue(Y.encodeStateAsUpdate(doc))
	const second = await search.find('book', { q: '.*', after: ids[11] })
	expect(second.nextCursor).toBeNull()
	expect(second.items[0].pageId).toBe(ids[12])
	expect(collab.getState).toHaveBeenCalledTimes(13)
	doc.destroy()
})

test('Проверяет доступ до чтения документа', async () => {
	pages.list.mockRejectedValue(new ForbiddenException())
	await expect(search.find('book', { q: 'a' }, 'reader')).rejects.toThrow(ForbiddenException)
	expect(collab.getState).not.toHaveBeenCalled()
})

test('Находит текст сквозь форматирование и исключает комментарии', async () => {
	const doc = new Y.Doc()
	const paragraph = new Y.XmlElement('paragraph')
	const text = new Y.XmlText()
	doc.getXmlFragment('content').push([paragraph])
	paragraph.push([text])
	text.insert(0, 'План работы')
	text.format(0, 2, { bold: {} })
	doc.getMap('comments').set('hidden', 'План secret')
	pages.list.mockResolvedValue([{ id: 'one', title: 'Chapter' }])
	collab.getState.mockResolvedValue(Y.encodeStateAsUpdate(doc))
	const result = await search.find('book', { q: 'пЛан' })
	expect(result.items).toHaveLength(1)
	expect(result.items[0]).toMatchObject({ pageId: 'one', title: 'Chapter', before: '', match: 'План', after: ' работы' })
	const anchor = Y.decodeRelativePosition(Buffer.from(result.items[0].anchor, 'base64url'))
	text.insert(0, 'xxx')
	expect(Y.createAbsolutePositionFromRelativePosition(anchor, doc)?.index).toBe(3)
	expect((await search.find('book', { q: 'secret' })).items).toEqual([])
	doc.destroy()
})
