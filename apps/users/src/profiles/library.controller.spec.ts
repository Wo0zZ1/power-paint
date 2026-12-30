import { decodeSearchCursor } from '@power-paint/contracts'

import { LibraryController, LibraryEntryDto } from './library.controller'

const resourceId = '30000000-0000-4000-8000-000000000022'
const key = { userId: 'owner', kind: 'board', resourceId }
const upsert = jest.fn()
const findMany = jest.fn().mockResolvedValue([])
const api = new LibraryController({client: {libraryEntry: {upsert, findMany}}} as never)

test('Открытие не сбрасывает закрепление, время выставляет сервер', async () => {
	await api.save('owner', {kind: 'board', resourceId, action: 'open'})
	expect(upsert).toHaveBeenCalledWith(expect.objectContaining({
		where: {userId_kind_resourceId: key}, update: {openedAt: expect.any(Date)},
	}))
})
test.each([
	['pin', true, true], ['unpin', true, false], ['remove', false, false],
] as const)('Избранное и закрепление согласованы для %s', async (action, favorite, pinned) => {
	await api.save('owner', {kind:'board', resourceId, action})
	expect(upsert).toHaveBeenLastCalledWith(expect.objectContaining({
		where: {userId_kind_resourceId:key},
		update: expect.objectContaining({favorite, pinned}),
	}))
})
test('Закреплённые видны первыми только в своём избранном', async () => {
	await api.favorites('owner')
	expect(findMany).toHaveBeenCalledWith(expect.objectContaining({
		where:{userId:'owner', favorite:true},
		orderBy: [{pinned:'desc'}, {savedAt:'desc'}, {kind:'asc'}, {resourceId:'asc'}],
	}))
})
test('Чужую личность и текст материала нельзя записать в историю', () => {
	expect(LibraryEntryDto.schema.safeParse({...key, action:'open', name:'Private'}).success).toBe(false)
})
test('История содержит только открытые ресурсы пользователя', async () => {
	await api.history('owner')
	expect(findMany).toHaveBeenLastCalledWith(expect.objectContaining({
		where:{userId:'owner', openedAt:{not:null}}, take:51,
	}))
})

test('История отдаёт курсор следующей страницы и применяет его без пропусков', async () => {
	const rows = Array.from({ length: 51 }, (_, index) => ({
		kind: 'board',
		resourceId: `30000000-0000-4000-8000-${String(index + 1).padStart(12, '0')}`,
		pinned: false,
		openedAt: new Date(Date.UTC(2026, 0, 1, 0, 0, 51 - index)),
	}))
	findMany.mockResolvedValueOnce(rows)

	const first = await api.history('owner')

	expect(first.items).toHaveLength(50)
	expect(decodeSearchCursor(first.nextCursor!, 'updated')).toEqual({
		sort: 'updated',
		value: rows[49].openedAt.toISOString(),
		id: `board:${rows[49].resourceId}`,
	})
	findMany.mockResolvedValueOnce([])
	await expect(api.history('owner', first.nextCursor!)).resolves.toEqual({
		items: [], nextCursor: null,
	})
	expect(findMany).toHaveBeenLastCalledWith(expect.objectContaining({
		take: 51,
		where: expect.objectContaining({
			OR: [
				{ openedAt: { lt: rows[49].openedAt } },
				{ openedAt: rows[49].openedAt, OR: [
					{ kind: { gt: 'board' } },
					{ kind: 'board', resourceId: { gt: rows[49].resourceId } },
				] },
			],
		}),
	}))
})

test('История отклоняет битый курсор до запроса', async () => {
	findMany.mockClear()
	await expect(api.history('owner', 'broken')).rejects.toMatchObject({ status: 400 })
	expect(findMany).not.toHaveBeenCalled()
})
