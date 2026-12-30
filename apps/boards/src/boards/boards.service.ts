import { randomUUID } from 'node:crypto'

import {
	BadRequestException,
	ServiceUnavailableException,
	ForbiddenException,
	Injectable,
	NotFoundException,
} from '@nestjs/common'
import {
	AccessRole,
	accessChanges,
	decodeSearchCursor,
	encodeSearchCursor,
} from '@power-paint/contracts'
import type {
	BoardsQuery,
	BoardsSearchQuery,
	BoardsSearchResponse,
	BoardWithAccess,
	SearchCursor,
} from '@power-paint/contracts'
import { AccessLevel } from '@power-paint/db'
import type { Prisma } from '@power-paint/db'

import { AccessService } from '../access/access.service'
import { CollabClient } from '../clients/collab.client'
import { CONFIG } from '../config'
import { EventsService } from '../events/events.service'
import { MembersService } from '../members.service'
import { PrismaService } from '../prisma.service'

import { BoardRepository } from './board.repository'
import type {
	CommentNotificationDto,
	CreateBoardDto,
	UpdateBoardDto,
} from './board.dto'
import { resolveBoardCommentRecipients } from './commentRecipients'

const searchOrderBy = {
	updated: [{ updatedAt: 'desc' }, { id: 'desc' }],
	name: [{ name: 'asc' }, { id: 'asc' }],
} satisfies Record<BoardsSearchQuery['sort'], Prisma.BoardOrderByWithRelationInput[]>

function decodeBoardSearchCursor(cursor: string, sort: BoardsSearchQuery['sort']) {
	const decoded = decodeSearchCursor(cursor, sort)
	if (!decoded) throw new BadRequestException('Invalid board search cursor')
	return decoded
}

function afterSearchCursor(cursor: SearchCursor): Prisma.BoardWhereInput {
	if (cursor.sort === 'name') {
		return {
			OR: [
				{ name: { gt: cursor.value } },
				{ name: cursor.value, id: { gt: cursor.id } },
			],
		}
	}

	const updatedAt = new Date(cursor.value)
	return {
		OR: [
			{ updatedAt: { lt: updatedAt } },
			{ updatedAt, id: { lt: cursor.id } },
		],
	}
}

function missingMaterial(error: unknown): never {
	if (error && typeof error === 'object' && 'code' in error && error.code === 'P2025')
		throw new NotFoundException('Material not found')
	throw error
}

@Injectable()
export class BoardsService {
	constructor(
		private readonly boards: BoardRepository,
		private readonly access: AccessService,
		private readonly members: MembersService,
		private readonly prisma: PrismaService,
		private readonly events: EventsService,
		private readonly collab: CollabClient,
	) {}

	async getAll(query: BoardsQuery, userId?: string) {
		const boards = await this.boards.findMany({
			where: {
				AND: [
					{ ownerId: query.userId, workspaceId: query.workspaceId },
					this.access.visibleBoards(userId),
				],
			},
			take: query.limit,
		})

		return this.withAccess(boards, userId)
	}

	async search(
		query: BoardsSearchQuery,
		userId?: string,
	): Promise<BoardsSearchResponse> {
		const { access, cursor, limit, q, sort, workspaceId } = query
		const conditions = [this.access.visibleBoards(userId)]
		if (query.profileId) {
			if (!userId) return { items: [], nextCursor: null }
			for (const participant of new Set([userId, query.profileId]))
				conditions.push({
					OR: [
						{ ownerId: participant },
						{ members: { some: { userId: participant } } },
						{ workspace: this.access.participatingTeams(userId, participant) },
					],
				})
		}
		if (cursor !== undefined) {
			conditions.push(afterSearchCursor(decodeBoardSearchCursor(cursor, sort)))
		}

		if (access === 'owned' || access === 'shared') {
			if (!userId) return { items: [], nextCursor: null }

			conditions.push(
				access === 'owned'
					? { ownerId: userId }
					: { ownerId: { not: userId }, members: { some: { userId } } },
			)
		}
		if (access === 'public') {
			conditions.push({ accessLevel: { not: AccessLevel.private } })
		}

		const where: Prisma.BoardWhereInput = { AND: conditions }
		if (workspaceId) where.workspaceId = workspaceId
		if (q) {
			// PostgreSQL использует LIKE для contains. Ищем эти символы буквально.
			where.name = { contains: q.replace(/[\\%_]/g, '\\$&'), mode: 'insensitive' }
		}

		const boards = await this.boards.findMany({
			where,
			orderBy: searchOrderBy[sort],
			take: limit + 1,
		})

		const page = boards.slice(0, limit)
		const last = boards.length > limit ? page.at(-1) : undefined
		const nextCursor = last
			? encodeSearchCursor({
					sort,
					value: sort === 'name' ? last.name : last.updatedAt.toISOString(),
					id: last.id,
				})
			: null

		return { items: await this.withAccess(page, userId), nextCursor }
	}

	async getMeta(id: string, actor?: string) {
		const board = await this.boards.findMeta(id)
		if (!board) throw new NotFoundException('Board not found')
		if (await this.access.toBoard(board, actor) === 'NONE') throw new NotFoundException('Board not found')
		return { name: board.name }
	}

	async getOne(id: string, userId?: string): Promise<BoardWithAccess> {
		const board = await this.boards.findById(id)
		if (!board) throw new NotFoundException('Board not found')

		const accessRole = await this.access.toBoard(board, userId)

		if (AccessRole[accessRole] < AccessRole.VIEWER) throw new ForbiddenException()

		const [members] = await this.members.enrich([board.members])

		return { board: { ...board, members }, accessRole }
	}

	async duplicate(source: string, data: CreateBoardDto, userId: string) {
		await this.getOne(source, userId)
		return this.create({ ...data, accessLevel: 'private' }, userId, source)
	}

	async create(data: CreateBoardDto, userId: string, source?: string): Promise<BoardWithAccess> {
		const workspace = await this.prisma.client.workspace.findUnique({
			where: { id: data.workspaceId },
		})

		if (!workspace) throw new NotFoundException('Workspace not found')

		const workspaceRole = await this.access.toWorkspace(workspace, userId)

		if (AccessRole[workspaceRole] < AccessRole.ADMIN)
			throw new ForbiddenException()

		const id = randomUUID()
		if (source) {
			const token = CONFIG.COLLAB_INTERNAL_TOKEN
			if (!token) throw new ServiceUnavailableException('Missing collaboration token')
			const url = new URL('/internal/documents/' + id + '/duplicate', CONFIG.COLLAB_SERVICE_URL)
			const deadline = Date.now() + 15000
			const response = await fetch(url, {
				method: 'POST',
				headers: { authorization: 'Bearer ' + token, 'x-source-board': source },
				signal: AbortSignal.timeout(15000),
			}).catch(() => null)
			if (!response?.ok || Date.now() >= deadline) throw new ServiceUnavailableException('Board copy failed')
		}
		const board = await this.boards.create({
			...(source && { id }),
			name: data.name,
			workspaceId: data.workspaceId,
			accessLevel: data.accessLevel,
			ownerId: userId,
		})

		return { board: { ...board, members: [] }, accessRole: 'OWNER' }
	}

	async update(
		id: string,
		data: UpdateBoardDto,
		userId: string,
	): Promise<BoardWithAccess> {
		const { accessRole, board } = await this.requireRole(id, userId, AccessRole.ADMIN)

		// Передать доску может только владелец: иначе администратор назначил бы
		// владельцем себя и получил право удаления.
		if (data.ownerId && AccessRole[accessRole] < AccessRole.OWNER)
			throw new ForbiddenException()

		await this.members.assertExist([
			...(data.members ?? []).map(member => member.userId),
			...(data.ownerId ? [data.ownerId] : []),
		])

		const recipients = accessChanges(board, data)
		const updated = await this.boards.update(
			id,
			{
				name: data.name, accessLevel: data.accessLevel, ownerId: data.ownerId,
				...(recipients.length && {
					notices: { create: recipients.map(change => ({ ...change, kind: 'board_access' })) },
				}),
			},
			data.members,
		)

		const [members] = await this.members.enrich([updated.members])

		// Права могли измениться - подключённые к холсту должны узнать об этом,
		// иначе исключённый участник продолжит рисовать до разрыва соединения.
		if (data.members || data.accessLevel || data.ownerId)
			this.events.boardAccessChanged({ boardId: id })

		return { board: { ...updated, members }, accessRole }
	}

	async notifications(actor: string, ids?: string[]) {
		const [accounts, comments] = await Promise.all([
			this.boards.notifications(actor, ids),
			this.boards.commentNotifications(actor, ids),
		])
		const roles = new Map<string, Promise<AccessRole>>()
		const visible = []
		for (const row of comments) {
			if (!roles.has(row.boardId))
				roles.set(row.boardId, this.access.toBoard(row.board, actor))
			if ((await roles.get(row.boardId)) === 'NONE') continue
			visible.push({
				id: row.id,
				kind: row.kind,
				createdAt: row.createdAt,
				readAt: row.readAt,
				boardId: row.boardId,
				threadId: row.threadId,
				board: { name: row.board.name },
			})
		}
		return [...accounts, ...visible]
			.sort(
				(a, b) =>
					b.createdAt.getTime() - a.createdAt.getTime() ||
					b.id.localeCompare(a.id),
			)
			.slice(0, 50)
	}

	async notifyComment(
		boardId: string,
		{ threadId, messageId }: CommentNotificationDto,
		actor: string,
	) {
		if (!actor) throw new ForbiddenException()
		const { board, accessRole } = await this.getOne(boardId, actor)
		if (AccessRole[accessRole] < AccessRole.EDITOR)
			throw new ForbiddenException()

		const context = await this.collab.getCommentContext(
			boardId,
			{ threadId, messageId },
			actor,
		)
		const workspace = await this.prisma.client.workspace.findUnique({
			where: { id: board.workspaceId },
			select: { ownerId: true, members: { select: { userId: true } } },
		})
		const allowed = new Set<string>([board.ownerId])
		for (const member of board.members) allowed.add(member.userId)
		if (workspace) {
			allowed.add(workspace.ownerId)
			for (const member of workspace.members) allowed.add(member.userId)
		}
		const [profiles] = await this.members.enrich([
			[...allowed].map((userId) => ({ userId })),
		])
		const names = new Map(
			profiles.map((profile) => [profile.userId, profile.user.name]),
		)
		const recipients = resolveBoardCommentRecipients({
			text: context.text,
			participantIds: context.participantIds,
			actor,
			names,
			allowed,
		})
		if (!recipients.size) return

		const settings = await this.prisma.client.notificationSettings.findMany({
			where: { userId: { in: [...recipients.keys()] } },
		})
		for (const { userId, mentions, replies } of settings) {
			const enabled =
				recipients.get(userId) === 'mention' ? mentions : replies
			if (!enabled) recipients.delete(userId)
		}
		if (!recipients.size) return
		await this.boards.createCommentNotifications(
			boardId,
			threadId,
			messageId,
			recipients,
		)
	}

	async readNotice(actor: string, id: string) {
		await Promise.all([
			this.boards.readNotice(actor, id),
			this.boards.readCommentNotification(actor, id),
		])
	}

	trashed(actor: string) {
		return this.boards.trashed(actor)
	}

	async restore(id: string, actor: string) {
		return this.boards.restore(id, actor).catch(missingMaterial)
	}

	private async requireOwner(id: string, actor: string) {
		const resource = await this.boards.findById(id)
		if (!resource || resource.ownerId !== actor) throw new ForbiddenException()
	}

	async move(id: string, actor: string, workspaceId: string) {
		await this.requireOwner(id, actor)
		const workspace = await this.prisma.client.workspace.findUnique({ where: { id: workspaceId } })
		if (!workspace) throw new NotFoundException()
		const role = await this.access.toWorkspace(workspace, actor)
		if (AccessRole[role] < AccessRole.ADMIN) throw new ForbiddenException()
		const moved = await this.boards.move(id, actor, workspaceId).catch(missingMaterial)
		this.events.boardAccessChanged({ boardId: id })
		return moved
	}

	async invite(id: string, actor: string, recipientId: string) {
		await this.requireOwner(id, actor)
		if (recipientId === actor) throw new BadRequestException('Cannot invite yourself')
		await this.members.assertExist([recipientId])
		return this.boards.invite(id, actor, recipientId).catch(missingMaterial)
	}

	async invitations(actor: string) {
		const invitations = (await this.boards.invitations(actor))
			.filter(row => row.resource.ownerId === row.senderId)
		const [contacts] = await this.members.enrich([invitations.map(row => ({
			userId: row.senderId === actor ? row.recipientId : row.senderId,
		}))])
		const names = new Map(contacts.map(contact => [contact.userId, contact.user.name]))
		return invitations.map(row => ({
			id: row.id,
			name: row.resource.name,
			incoming: row.recipientId === actor,
			contact: names.get(row.senderId === actor ? row.recipientId : row.senderId),
		}))
	}

	async accept(id: string, actor: string) {
		const result = await this.boards.accept(id, actor)
		if (!result) throw new NotFoundException('Invitation not found')
		return result
	}

	dismiss(id: string, actor: string) {
		return this.boards.dismiss(id, actor)
	}

	async remove(id: string, userId: string): Promise<BoardWithAccess> {
		await this.requireOwner(id, userId)
		const accessRole = 'OWNER' as const

		const removed = await this.boards.remove(id, userId).catch(missingMaterial)

		this.events.boardAccessChanged({ boardId: id })
		const [members] = await this.members.enrich([removed.members])

		return { board: { ...removed, members }, accessRole }
	}

	private async withAccess(
		boards: Awaited<ReturnType<BoardRepository['findMany']>>,
		userId?: string,
	): Promise<BoardWithAccess[]> {
		const enriched = await this.members.enrich(boards.map(board => board.members))

		return Promise.all(
			boards.map(async (board, index) => ({
				board: { ...board, members: enriched[index] },
				accessRole: await this.access.toBoard(board, userId),
			})),
		)
	}

	private async requireRole(id: string, userId: string, minimum: number) {
		const board = await this.boards.findById(id)
		if (!board) throw new NotFoundException('Board not found')

		const accessRole = await this.access.toBoard(board, userId)

		if (AccessRole[accessRole] < minimum) throw new ForbiddenException()

		return { accessRole, board }
	}
}
