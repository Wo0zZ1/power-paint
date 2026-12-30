import type { AddressInfo } from 'node:net'

import { Module } from '@nestjs/common'
import type { INestApplication } from '@nestjs/common'
import { APP_PIPE, NestFactory } from '@nestjs/core'
import type { Board, BoardMember, Prisma } from '@power-paint/db'
import { ZodValidationPipe } from 'nestjs-zod'

import { AccessService } from '../access/access.service'
import { MembersService } from '../members.service'
import type { PrismaService } from '../prisma.service'

import { BoardRepository } from './board.repository'
import { BoardsController } from './boards.controller'
import { BoardsService } from './boards.service'

const actorId = 'user-1'
const workspaceId = '30000000-0000-4000-8000-000000000000'
const updatedAt = new Date('2026-11-22T10:00:00.000Z')
const makeBoard = (sequence: number, name: string, date = updatedAt): BoardRow => ({
	id: `12000000-0000-4000-8000-${String(sequence).padStart(12, '0')}`,
	name,
	ownerId: 'user-2',
	workspaceId,
	accessLevel: 'private' as const,
	createdAt: updatedAt,
	updatedAt: date,
	members: [],
})

type BoardRow = Omit<Board, 'lightPreview' | 'darkPreview'> & { members: BoardMember[] }

const actorVisibility = {
	OR: [
		{ ownerId: actorId },
		{ workspace: { ownerId: actorId } },
		{ members: { some: { userId: actorId } } },
		{ workspace: { members: { some: { userId: actorId } } } },
		{ accessLevel: { not: 'private' } },
		{ workspace: { accessLevel: { not: 'private' } } },
	],
}

const guestVisibility = {
	OR: [
		{ accessLevel: { not: 'private' } },
		{ workspace: { accessLevel: { not: 'private' } } },
	],
}

describe('BoardsController', () => {
	let app: INestApplication
	let baseUrl: string
	const findMany = jest.fn<Promise<BoardRow[]>, [Prisma.BoardFindManyArgs]>()

	beforeAll(async () => {
		const prisma = {
			client: {
				board: { findMany },
				workspace: {
					findUnique: async () => ({
						id: workspaceId,
						name: 'Workspace',
						type: 'team',
						ownerId: 'workspace-owner',
						accessLevel: 'public_view',
						preview: null,
						updatedAt,
						createdAt: updatedAt,
					}),
				},
				boardMember: { findUnique: async () => null },
				workspaceMember: { findUnique: async () => null },
			},
		} as unknown as PrismaService
		const service = new BoardsService(
			new BoardRepository(prisma),
			new AccessService(prisma),
			new MembersService({ getMany: async () => new Map() } as never),
			prisma,
			{} as never,
			{} as never,
		)

		@Module({
			controllers: [BoardsController],
			providers: [
				{ provide: BoardsService, useValue: service },
				{ provide: APP_PIPE, useClass: ZodValidationPipe },
			],
		})
		class TestModule {}

		app = await NestFactory.create(TestModule, { logger: false })
		await app.listen(0, '127.0.0.1')
		const { port } = app.getHttpServer().address() as AddressInfo
		baseUrl = `http://127.0.0.1:${port}/api/boards`
	})

	afterAll(async () => app?.close())

	beforeEach(() => findMany.mockReset().mockResolvedValue([]))

	const search = (query: Record<string, string> = {}, userId?: string) =>
		fetch(`${baseUrl}/search?${new URLSearchParams(query)}`, {
			headers: userId ? { 'x-user-id': userId } : undefined,
		})

	test('Профиль отбирает совместные материалы до ограничения выдачи и закрыт гостю', async () => {
		const profileId = '30000000-0000-4000-8000-000000000022'
		await search({ profileId })
		expect(findMany).not.toHaveBeenCalled()
		expect((await search({ profileId, limit: '6' }, actorId)).status).toBe(200)
		const participation = (userId: string) => ({
			OR: expect.arrayContaining([
				{ ownerId: userId },
				{ members: { some: { userId } } },
				{ workspace: expect.objectContaining({ type: 'team' }) },
			]),
		})
		expect(findMany.mock.calls[0][0]).toMatchObject({
			take: 7,
			where: { AND: expect.arrayContaining([participation(actorId), participation(profileId)]) },
		})
	})

	test('Обычный GET /api/boards возвращает прежний массив', async () => {
		const board = makeBoard(1, 'Первая')
		findMany.mockResolvedValueOnce([board])

		const response = await fetch(`${baseUrl}?limit=1`)

		expect(response.status).toBe(200)
		expect(await response.json()).toEqual([
			{
				board: { ...board, createdAt: updatedAt.toISOString(), updatedAt: updatedAt.toISOString() },
				accessRole: 'VIEWER',
			},
		])
		expect(findMany).toHaveBeenCalledWith(
			expect.objectContaining({ take: 1, orderBy: { updatedAt: 'desc' } }),
		)
	})

	test('Пустой q равнозначен отсутствующему q', async () => {
		const empty = await search({ q: '  \t  ' })
		const omitted = await search()

		expect(empty.status).toBe(200)
		expect(omitted.status).toBe(200)
		expect(await empty.json()).toEqual({ items: [], nextCursor: null })
		expect(await omitted.json()).toEqual({ items: [], nextCursor: null })
		expect(findMany).toHaveBeenCalledTimes(2)
		expect(findMany.mock.calls[0][0]).toEqual(findMany.mock.calls[1][0])
		expect(findMany.mock.calls[0][0]).toMatchObject({
			take: 25,
			where: { AND: expect.arrayContaining([guestVisibility]) },
		})
		expect(findMany.mock.calls[0][0].where?.name).toBeUndefined()
	})

	test('Передаёт обрезанный q и рабочую область в Prisma до ограничения страницы', async () => {
		const response = await search({ q: '  План_100%  ', workspaceId, limit: '2' })

		expect(response.status).toBe(200)
		expect(findMany).toHaveBeenCalledWith(expect.objectContaining({
			where: expect.objectContaining({
				workspaceId,
				name: { contains: 'План\\_100\\%', mode: 'insensitive' },
			}),
			take: 3,
		}))
	})

	test.each([
		['owned', { ownerId: actorId }],
		['shared', { ownerId: { not: actorId }, members: { some: { userId: actorId } } }],
		['public', { accessLevel: { not: 'private' } }],
	])('Фильтр %s ограничивает видимые доски до разбивки на страницы', async (access, filter) => {
		const response = await search({ access, limit: '1' }, actorId)

		expect(response.status).toBe(200)
		expect(findMany).toHaveBeenCalledWith(expect.objectContaining({
			where: expect.objectContaining({ AND: expect.arrayContaining([actorVisibility, filter]) }),
			take: 2,
		}))
	})

	test('Гость получает публичную доску и доску с унаследованным публичным доступом', async () => {
		const inherited = makeBoard(1, 'Наследование')
		const direct = { ...makeBoard(2, 'Публичная'), accessLevel: 'public_edit' as const }
		findMany.mockResolvedValueOnce([direct, inherited])

		const response = await search()

		expect(response.status).toBe(200)
		const { items } = await response.json()
		expect(items.map(({ board, accessRole }: { board: Board; accessRole: string }) =>
			[board.id, accessRole],
		)).toEqual([[direct.id, 'EDITOR'], [inherited.id, 'VIEWER']])
		expect(findMany).toHaveBeenCalledWith(expect.objectContaining({
			where: expect.objectContaining({ AND: expect.arrayContaining([guestVisibility]) }),
		}))
	})

	test.each(['owned', 'shared'])('Гость получает пустую страницу с фильтром %s', async access => {
		const response = await search({ access })

		expect(response.status).toBe(200)
		expect(await response.json()).toEqual({ items: [], nextCursor: null })
		expect(findMany).not.toHaveBeenCalled()
	})

	test.each([
		{
			sort: 'updated',
			orderBy: [{ updatedAt: 'desc' }, { id: 'desc' }],
			rows: [
				makeBoard(3, 'Бета'), makeBoard(2, 'Альфа'), makeBoard(1, 'Альфа'),
				makeBoard(4, 'Январь', new Date('2026-11-21T10:00:00.000Z')),
			],
			after: {
				OR: [
					{ updatedAt: { lt: updatedAt } },
					{ updatedAt, id: { lt: makeBoard(2, 'Альфа').id } },
				],
			},
		},
		{
			sort: 'name',
			orderBy: [{ name: 'asc' }, { id: 'asc' }],
			rows: [
				makeBoard(1, 'Альфа'), makeBoard(2, 'Альфа'),
				makeBoard(3, 'Альфа'), makeBoard(4, 'Бета'),
			],
			after: {
				OR: [
					{ name: { gt: 'Альфа' } },
					{ name: 'Альфа', id: { gt: makeBoard(2, 'Альфа').id } },
				],
			},
		},
	])('Пагинация по $sort сохраняет все id при совпадении первого ключа', async ({ sort, orderBy, rows, after }) => {
		findMany.mockResolvedValueOnce(rows.slice(0, 3)).mockResolvedValueOnce(rows.slice(2))

		const firstResponse = await search({ sort, limit: '2' })
		expect(firstResponse.status).toBe(200)
		const first = await firstResponse.json()
		expect(first.nextCursor).toEqual(expect.stringMatching(/^[A-Za-z0-9_-]+$/))
		expect(first.nextCursor).not.toBe(rows[1].id)

		const secondResponse = await search({ sort, limit: '2', cursor: first.nextCursor })
		expect(secondResponse.status).toBe(200)
		const second = await secondResponse.json()

		expect([...first.items, ...second.items].map(({ board }: { board: Board }) => board.id))
			.toEqual(rows.map(board => board.id))
		expect(second.nextCursor).toBeNull()
		expect(findMany).toHaveBeenNthCalledWith(1, expect.objectContaining({ orderBy, take: 3 }))
		expect(findMany).toHaveBeenNthCalledWith(2, expect.objectContaining({
			orderBy,
			take: 3,
			where: expect.objectContaining({ AND: expect.arrayContaining([guestVisibility, after]) }),
		}))
	})

	test.each([
		'',
		'%%%',
		makeBoard(1, 'Альфа').id,
		Buffer.from(JSON.stringify({ sort: 'updated', value: 'invalid', id: makeBoard(1, 'Альфа').id })).toString('base64url'),
		Buffer.from(JSON.stringify({ sort: 'updated', value: updatedAt.toISOString(), id: null })).toString('base64url'),
	])('Некорректный cursor %j возвращает 400', async cursor => {
		expect((await search({ cursor })).status).toBe(400)
		expect(findMany).not.toHaveBeenCalled()
	})

	test('Cursor от сортировки по имени отклоняется при сортировке по дате', async () => {
		findMany.mockResolvedValueOnce([makeBoard(1, 'Альфа'), makeBoard(2, 'Бета')])
		const firstResponse = await search({ sort: 'name', limit: '1' })
		expect(firstResponse.status).toBe(200)
		const first = await firstResponse.json()

		expect((await search({ sort: 'updated', cursor: first.nextCursor })).status).toBe(400)
		expect(findMany).toHaveBeenCalledTimes(1)
	})

	test.each<Record<string, string>>([
		{ limit: '0' }, { limit: '101' }, { limit: '1.5' }, { sort: 'other' },
		{ access: 'other' }, { workspaceId: 'invalid' },
	])('Некорректный query %j возвращает 400', async query => {
		expect((await search(query)).status).toBe(400)
		expect(findMany).not.toHaveBeenCalled()
	})
})
