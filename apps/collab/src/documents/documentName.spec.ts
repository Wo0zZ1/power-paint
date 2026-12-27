import { parseDocumentName } from './documentName'

describe('parseDocumentName', () => {
	test('Сохраняет формат комнаты доски', () => {
		const id = crypto.randomUUID()
		expect(parseDocumentName(id)).toEqual({ kind: 'board', id })
	})

	test('Распознаёт комнату страницы тетради', () => {
		const id = crypto.randomUUID()
		expect(parseDocumentName(`notebook-page:${id}`)).toEqual({ kind: 'notebook-page', id })
	})

	test.each([
		'invalid',
		'notebook-page:invalid/access',
		`notebook-page:${crypto.randomUUID()}/access?userId=attacker`,
		`${crypto.randomUUID()}/access?userId=attacker`,
	])('Отклоняет небезопасное имя %s', name => {
		expect(parseDocumentName(name)).toBeNull()
	})
})
