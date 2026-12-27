import type { AddressInfo } from 'node:net'

import { Module } from '@nestjs/common'
import type { INestApplication } from '@nestjs/common'
import { APP_PIPE, NestFactory } from '@nestjs/core'
import type { AccessRole, PublicUser } from '@power-paint/contracts'
import type { Notebook, NotebookMember, Prisma } from '@power-paint/db'
import { ZodValidationPipe } from 'nestjs-zod'

import { AccessService } from '../access/access.service'
import { BoardsClient } from '../clients/boards.client'
import { UsersClient } from '../clients/users.client'
import { MembersService } from '../members.service'
import type { PrismaService } from '../prisma.service'

import { NotebookRepository } from './notebook.repository'
import { NotebooksController } from './notebooks.controller'
import { NotebooksService } from './notebooks.service'

const workspaceId = '10000000-0000-4000-8000-000000000001'
const actorId = 'user-1'
const timestamp = '2026-11-22T10:00:00.000Z'
const updatedAt = new Date(timestamp)
const publicFilter = { accessLevel: { not: 'private' } }
const actorVisibility = {
	OR: [{ ownerId: actorId }, { members: { some: { userId: actorId } } }, publicFilter],
}

type NotebookRow = Notebook & { members: NotebookMember[]; _count?: { pages: number } }

const row = (id: string, name: string, date = updatedAt): NotebookRow => ({
	id, name, workspaceId, ownerId: 'user-2', accessLevel: 'private',
	createdAt: updatedAt, updatedAt: date, members: [],
})

const encodeCursor = (data: unknown) =>
	Buffer.from(JSON.stringify(data)).toString('base64url')

describe('NotebooksController', () => {
	let app: INestApplication
	let baseUrl: string
	const findMany = jest.fn<Promise<NotebookRow[]>, [Prisma.NotebookFindManyArgs]>()
	const getWorkspaceAccess = jest.fn<Promise<AccessRole>, [string, string?]>()
	const visibleWorkspaceIds = jest.fn<Promise<string[]>, [string?]>()
	const users = new UsersClient()
	const getMany = jest.spyOn(users, 'getMany')

	beforeAll(async () => {
		const prisma = {
			client: {
				notebook: { findMany: async (args: Prisma.NotebookFindManyArgs) => (await findMany(args)).map(row => args.include?._count ? { _count: { pages: 0 }, pages: [], ...row } : row), findUnique: async () => null },
				notebookMember: { findUnique: async () => null },
			},
		} as unknown as PrismaService
		const boards = Object.assign(new BoardsClient(), {
			getWorkspaceAccess, visibleWorkspaceIds, participantWorkspaceIds: async () => [workspaceId],
		})
		const service = new NotebooksService(
			new NotebookRepository(prisma),
			new AccessService(boards, prisma),
			new MembersService(users),
			boards,
			{} as never,
		)

		@Module({
			controllers: [NotebooksController],
			providers: [
				{ provide: NotebooksService, useValue: service },
				{ provide: APP_PIPE, useClass: ZodValidationPipe },
			],
		})
		class TestModule {}

		app = await NestFactory.create(TestModule, { logger: false })
		await app.listen(0, '127.0.0.1')
		const { port } = app.getHttpServer().address() as AddressInfo
		baseUrl = `http://127.0.0.1:${port}/api/notebooks`
	})

	afterAll(async () => app?.close())

	beforeEach(() => {
		findMany.mockReset().mockResolvedValue([])
		visibleWorkspaceIds.mockReset().mockResolvedValue([])
		getWorkspaceAccess.mockReset().mockResolvedValue('NONE')
		getMany.mockReset().mockResolvedValue(new Map())
	})

	const search = (params: Record<string, string> = {}, userId?: string) =>
		fetch(`${baseUrl}/search?${new URLSearchParams(params)}`, {
			headers: userId ? { 'x-user-id': userId } : undefined,
		})

	test('Для обложки выбирает три первые активные страницы без содержимого', async () => {
		findMany.mockResolvedValueOnce([{ ...row('n1', 'Проект'), ...{ pages: [{ title: 'План' }, { title: '' }] } }])
		const response = await search({}, actorId)
		expect(findMany.mock.calls[0][0].include?.pages).toEqual({
			where: { deletedAt: null },
			select: { title: true },
			orderBy: [{ position: 'asc' }, { id: 'asc' }],
			take: 3,
		})
		const { items } = await response.json()
		expect(items[0].pageTitles).toEqual(['План', ''])
		expect(items[0].notebook).not.toHaveProperty('pages')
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
				{ workspaceId: { in: [workspaceId] } },
			]),
		})
		expect(findMany.mock.calls[0][0]).toMatchObject({
			take: 7,
			where: { trash: null, AND: expect.arrayContaining([participation(actorId), participation(profileId)]) },
		})
	})

	test('Прежний GET возвращает массив тетрадей области с унаследованным доступом', async () => {
		const notebook = row('n1', 'Конспект')
		getWorkspaceAccess.mockResolvedValue('VIEWER')
		findMany.mockResolvedValue([notebook])

		const response = await fetch(`${baseUrl}?workspaceId=${workspaceId}&limit=1`)

		expect(response.status).toBe(200)
		expect(await response.json()).toEqual([{
			notebook: { ...notebook, createdAt: timestamp, updatedAt: timestamp }, accessRole: 'VIEWER',
		}])
		expect(findMany).toHaveBeenCalledWith({
			where: { trash: null, workspaceId }, include: { members: true }, take: 1, orderBy: { updatedAt: 'desc' },
		})
	})

	test('Глобальный поиск учитывает приватные тетради доступных областей до take', async () => {
		visibleWorkspaceIds.mockResolvedValue([workspaceId])
		const response = await search({ limit: '1' }, actorId)
		expect(response.status).toBe(200)
		expect(findMany).toHaveBeenCalledWith(expect.objectContaining({
			where: { trash: null, AND: [{ OR: [actorVisibility, { workspaceId: { in: [workspaceId] } }] }] },
			take: 2,
		}))
	})
	test('Пробельный q эквивалентен отсутствующему запросу и сохраняет видимость гостя', async () => {
		const blank = await search({ q: ' \t ' })
		const omitted = await search()

		expect(blank.status).toBe(200)
		expect(omitted.status).toBe(200)
		expect(await blank.json()).toEqual({ items: [], nextCursor: null })
		expect(await omitted.json()).toEqual({ items: [], nextCursor: null })
		expect(findMany.mock.calls[0]).toEqual(findMany.mock.calls[1])
		expect(findMany).toHaveBeenCalledWith({
			where: { trash: null, AND: [publicFilter] },
			include: {
				members: true,
				_count: { select: { pages: { where: { deletedAt: null } } } },
				pages: {
					where: { deletedAt: null },
					select: { title: true },
					orderBy: [{ position: 'asc' }, { id: 'asc' }],
					take: 3,
				},
			},
			take: 25,
			orderBy: [{ updatedAt: 'desc' }, { id: 'desc' }],
		})
	})

	test('Ищет обрезанную подстроку без учёта регистра в выбранной области до take', async () => {
		const response = await search({ workspaceId, q: '  План_100%  ', limit: '2' }, actorId)

		expect(response.status).toBe(200)
		expect(findMany).toHaveBeenCalledWith(expect.objectContaining({
			where: {
				trash: null, workspaceId,
				name: { contains: 'План\\_100\\%', mode: 'insensitive' },
				AND: [actorVisibility],
			},
			take: 3,
		}))
	})

	test.each([
		['owned', { ownerId: actorId }],
		['shared', { ownerId: { not: actorId }, members: { some: { userId: actorId } } }],
		['public', publicFilter],
	])('Применяет фильтр %s вместе с видимостью до take', async (access, filter) => {
		const response = await search({ access, limit: '1' }, actorId)

		expect(response.status).toBe(200)
		expect(findMany).toHaveBeenCalledWith(expect.objectContaining({
			where: { trash: null, AND: expect.arrayContaining([actorVisibility, filter]) },
			take: 2,
		}))
	})

	test.each(['owned', 'shared'])('Возвращает гостю пустой результат для %s', async access => {
		expect(await (await search({ access })).json()).toEqual({ items: [], nextCursor: null })
		expect(findMany).not.toHaveBeenCalled()
	})

	test('При доступе к области возвращает приватную тетрадь со всеми полями карточки', async () => {
		const notebook = row('n1', 'Конспект')
		const member = { notebookId: notebook.id, userId: actorId, role: 'viewer' as const }
		const user: PublicUser = {
			id: actorId, name: 'Ученик', image: null,
			preferredColor: '#000000', created_at: updatedAt,
		}
		getWorkspaceAccess.mockResolvedValue('EDITOR')
		findMany.mockResolvedValue([{ ...notebook, members: [member], _count: { pages: 3 } }])
		getMany.mockResolvedValue(new Map([[actorId, user]]))

		const response = await search({ workspaceId }, actorId)

		expect(response.status).toBe(200)
		expect(findMany).toHaveBeenCalledWith(expect.objectContaining({
			where: { trash: null, workspaceId },
		}))
		expect(await response.json()).toEqual({
			items: [{
				notebook: {
					...notebook, createdAt: timestamp, updatedAt: timestamp,
					members: [{ ...member, user: { ...user, created_at: timestamp } }],
				},
				accessRole: 'EDITOR', pageCount: 3, pageTitles: [],
			}],
			nextCursor: null,
		})
	})

	test('Публичный фильтр проверяет уровень самой тетради при доступе к области', async () => {
		getWorkspaceAccess.mockResolvedValue('VIEWER')

		expect((await search({ workspaceId, access: 'public' })).status).toBe(200)
		expect(findMany).toHaveBeenCalledWith(expect.objectContaining({
			where: { trash: null, workspaceId, AND: [publicFilter] },
		}))
	})

	test.each([
		{
			sort: 'updated',
			value: timestamp,
			orderBy: [{ updatedAt: 'desc' }, { id: 'desc' }],
			rows: [row('n3', 'Три'), row('n2', 'Два'), row('n1', 'Один'), row('n4', 'Раньше', new Date('2026-11-21'))],
			boundary: { OR: [{ updatedAt: { lt: updatedAt } }, { updatedAt, id: { lt: 'n2' } }] },
		},
		{
			sort: 'name',
			value: 'Альфа',
			orderBy: [{ name: 'asc' }, { id: 'asc' }],
			rows: [row('n1', 'Альфа'), row('n2', 'Альфа'), row('n3', 'Альфа'), row('n4', 'Бета')],
			boundary: { OR: [{ name: { gt: 'Альфа' } }, { name: 'Альфа', id: { gt: 'n2' } }] },
		},
	])('Пагинация по $sort сохраняет порядок при равном первом ключе', async ({ sort, value, orderBy, rows, boundary }) => {
		findMany.mockResolvedValueOnce(rows.slice(0, 3)).mockResolvedValueOnce(rows.slice(2))

		const firstResponse = await search({ sort, limit: '2' }, actorId)
		expect(firstResponse.status).toBe(200)
		const first = await firstResponse.json()
		expect(first.nextCursor).toBe(encodeCursor({ sort, value, id: 'n2' }))

		const secondResponse = await search({ sort, limit: '2', cursor: first.nextCursor }, actorId)
		expect(secondResponse.status).toBe(200)
		const second = await secondResponse.json()

		expect([...first.items, ...second.items].map(({ notebook }: { notebook: Notebook }) => notebook.id))
			.toEqual(rows.map(notebook => notebook.id))
		expect(second.nextCursor).toBeNull()
		expect(findMany).toHaveBeenNthCalledWith(1, expect.objectContaining({ orderBy, take: 3 }))
		expect(findMany).toHaveBeenNthCalledWith(2, expect.objectContaining({
			where: { trash: null, AND: expect.arrayContaining([actorVisibility, boundary]) },
			orderBy,
			take: 3,
		}))
	})

	test.each<Record<string, string>>([
		{ cursor: '' },
		{ cursor: '%%%' },
		{ cursor: 'n2' },
		{ cursor: encodeCursor({ sort: 'updated', value: 'invalid', id: 'n2' }) },
		{ cursor: encodeCursor({ sort: 'updated', value: timestamp, id: '' }) },
		{ cursor: encodeCursor({ sort: 'name', value: 'Альфа', id: 'n2' }) },
		{ sort: 'name', cursor: encodeCursor({ sort: 'name', value: '\0', id: 'n2' }) },
		{ q: '\0' },
		{ limit: '0' },
		{ limit: '101' },
		{ limit: '1.5' },
		{ sort: 'other' },
		{ access: 'other' },
		{ workspaceId: 'invalid' },
	])('Отклоняет некорректный query %j с HTTP 400 до обращения к сервисам', async query => {
		expect((await search(query)).status).toBe(400)
		expect(findMany).not.toHaveBeenCalled()
		expect(getWorkspaceAccess).not.toHaveBeenCalled()
	})
})
