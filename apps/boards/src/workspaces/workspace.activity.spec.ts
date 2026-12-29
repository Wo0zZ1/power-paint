import { BadRequestException, ForbiddenException } from '@nestjs/common'
import { workspaceActivityQuerySchema } from '@power-paint/contracts'

import { WorkspaceRepository } from './workspace.repository'
import { WorkspacesService } from './workspaces.service'

const team = {
	id: 'team',
	type: 'team',
	name: 'Team',
	ownerId: 'owner',
	accessLevel: 'private',
	members: [
		{ userId: 'alice', role: 'editor' },
		{ userId: 'bob', role: 'admin' },
	],
	boards: [],
	updatedAt: new Date(),
}
const setup = () => {
	const workspace = {
		findFirst: jest.fn(),
		findUnique: jest.fn().mockResolvedValue(team),
		update: jest.fn().mockResolvedValue(team),
		create: jest.fn().mockResolvedValue(team),
	}
	const repo = new WorkspaceRepository({ client: { workspace } } as never)
	const getMany = jest
		.fn()
		.mockResolvedValue(
			new Map([
				['owner', { id: 'owner', name: 'Max', image: null, email: 'private' }],
			]),
		)
	const service = new WorkspacesService(
		repo,
		{ toWorkspace: jest.fn().mockResolvedValue('OWNER') } as never,
		{
			assertExist: jest.fn(),
			enrich: jest.fn(async (groups) => groups),
		} as never,
		{ boardAccessChanged: jest.fn() } as never,
		{ getMany } as never,
	)
	return { service, workspace, getMany }
}

test('создание команды и событие сохраняются одной операцией', async () => {
	const { workspace, service } = setup()
	await service.create({ name: 'Team' }, 'owner')
	expect(workspace.create.mock.calls[0][0].data.activity.create).toEqual({
		actorId: 'owner',
		kind: 'created',
	})
})

test('одно изменение записывает все затронутые категории без имён и списка участников', async () => {
	const { workspace, service } = setup()
	await service.update(
		'team',
		{ name: 'New', members: [], ownerId: 'bob', accessLevel: 'public_view' },
		'owner',
	)
	const { where, data } = workspace.update.mock.calls[0][0]
	expect(where).toMatchObject({ id: 'team', updatedAt: team.updatedAt })
	expect(data.activity.create).toEqual(
		['renamed', 'access_changed', 'owner_changed', 'members_changed'].map(
			(kind) => ({ actorId: 'owner', kind }),
		),
	)
	expect(data.activity.deleteMany.createdAt.lt).toBeInstanceOf(Date)
})

test('перестановка участников и прежние значения не создают события', async () => {
	const { workspace, service } = setup()
	await service.update(
		'team',
		{
			name: team.name,
			members: [
				{ userId: 'bob', role: 'admin' },
				{ userId: 'alice', role: 'editor' },
			],
		},
		'owner',
	)
	expect(workspace.update.mock.calls[0][0].data.activity?.create ?? []).toEqual(
		[],
	)
})

test('смена роли без изменения состава попадает в историю', async () => {
	const { workspace, service } = setup()
	await service.update(
		'team',
		{
			members: [
				{ userId: 'alice', role: 'viewer' },
				{ userId: 'bob', role: 'admin' },
			],
		},
		'owner',
	)
	expect(workspace.update.mock.calls[0][0].data.activity.create).toEqual([
		{ actorId: 'owner', kind: 'members_changed' },
	])
})

test('без прямого участия или после отзыва доступа история и профили недоступны', async () => {
	const { workspace, service, getMany } = setup()
	workspace.findFirst.mockResolvedValue(null)
	await expect(
		service.activity('team', { limit: 5 }, 'visitor'),
	).rejects.toBeInstanceOf(ForbiddenException)
	expect(workspace.findFirst.mock.calls[0][0].where).toEqual({
		id: 'team',
		type: 'team',
		OR: [{ ownerId: 'visitor' }, { members: { some: { userId: 'visitor' } } }],
	})
	expect(getMany).not.toHaveBeenCalled()
})

test('страницы с одинаковым временем используют второй ключ и один запрос профилей', async () => {
	const { workspace, service, getMany } = setup()
	const createdAt = new Date()
	const rows = ['c', 'b', 'a'].map((id) => ({
		id,
		actorId: 'owner',
		kind: 'renamed',
		createdAt,
	}))
	workspace.findFirst
		.mockResolvedValueOnce({ activity: rows })
		.mockResolvedValueOnce({ activity: rows.slice(2) })
	const first = await service.activity('team', { limit: 2 }, 'alice')
	expect(first.items.map((item) => item.id)).toEqual(['c', 'b'])
	expect(first.items[0].actor).toEqual({
		id: 'owner',
		name: 'Max',
		image: null,
	})
	expect(getMany).toHaveBeenCalledWith(['owner'])
	expect(first.nextCursor).toBeTruthy()
	const last = await service.activity(
		'team',
		{ limit: 2, cursor: first.nextCursor! },
		'alice',
	)
	const query = workspace.findFirst.mock.calls[1][0].select.activity
	expect(query).toMatchObject({
		take: 3,
		orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
		where: {
			createdAt: { gte: expect.any(Date) },
			OR: [{ createdAt: { lt: createdAt } }, { createdAt, id: { lt: 'b' } }],
		},
	})
	expect(last.items.map((item) => item.id)).toEqual(['a'])
	expect(last.nextCursor).toBeNull()
})

test('невалидный курсор отклоняется до обращения к базе', async () => {
	const { workspace, service } = setup()
	await expect(
		service.activity('team', { limit: 2, cursor: '!?invalid' }, 'alice'),
	).rejects.toBeInstanceOf(BadRequestException)
	expect(workspace.findFirst).not.toHaveBeenCalled()
})

test('при конфликте записи возвращается 409 без перезаписи новой версии', async () => {
	const { workspace, service } = setup()
	workspace.update.mockRejectedValueOnce({ code: 'P2025' })
	await expect(
		service.update('team', { name: 'Stale' }, 'owner'),
	).rejects.toMatchObject({ status: 409 })
	expect(workspace.update).toHaveBeenCalledTimes(1)
})

test('тридцатый день попадает в выдачу, удаляются только более старые события', async () => {
	const { workspace, service } = setup()
	jest.useFakeTimers({ now: new Date('2026-03-15T12:15:17.001Z') })
	try {
		workspace.findFirst.mockResolvedValue({ activity: [] })
		await service.activity('team', { limit: 1 }, 'owner')
		await service.update('team', { name: 'New' }, 'owner')
		const boundary = new Date('2026-02-13T12:15:17.001Z')
		expect(
			workspace.findFirst.mock.calls[0][0].select.activity.where.createdAt,
		).toEqual({ gte: boundary })
		expect(workspace.update.mock.calls[0][0].data.activity.deleteMany).toEqual({
			createdAt: { lt: boundary },
		})
	} finally {
		jest.useRealTimers()
	}
})

test('изменение только состава также меняет версию области для следующей записи', async () => {
	const { workspace, service } = setup()
	await service.update('team', { members: [] }, 'owner')
	expect(
		workspace.update.mock.calls[0][0].data.updatedAt.getTime(),
	).toBeGreaterThan(team.updatedAt.getTime())
})

test('история принимает только ограниченную длину страницы', () => {
	expect(workspaceActivityQuerySchema.parse({})).toEqual({ limit: 24 })
	expect(workspaceActivityQuerySchema.parse({ limit: '100' })).toEqual({
		limit: 100,
	})
	for (const limit of ['0', '101', '2.1', 'x'])
		expect(workspaceActivityQuerySchema.safeParse({ limit }).success).toBe(
			false,
		)
})
