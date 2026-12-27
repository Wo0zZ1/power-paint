import {
	BadRequestException,
	ForbiddenException,
	Injectable,
	NotFoundException,
} from '@nestjs/common'
import { AccessRole } from '@power-paint/contracts'
import type {
	NotebooksQuery,
	NotebooksSearchQuery,
	NotebooksSearchResponse,
	NotebookWithAccess,
} from '@power-paint/contracts'
import { NotebookAccessLevel } from '@power-paint/db'
import type { Prisma } from '@power-paint/db'
import { z } from 'zod'

import { AccessService } from '../access/access.service'
import { CollabClient } from '../clients/collab.client'
import { BoardsClient } from '../clients/boards.client'
import { MembersService } from '../members.service'

import type { CreateNotebookDto, UpdateNotebookDto } from './notebook.dto'
import { NotebookRepository } from './notebook.repository'

const searchOrderBy = {
	updated: [{ updatedAt: 'desc' }, { id: 'desc' }],
	name: [{ name: 'asc' }, { id: 'asc' }],
} satisfies Record<NotebooksSearchQuery['sort'], Prisma.NotebookOrderByWithRelationInput[]>

const cursorTextSchema = z.string().refine(value => !value.includes('\0'))
const cursorIdSchema = cursorTextSchema.min(1)
const searchCursorSchema = z.discriminatedUnion('sort', [
	z.object({ sort: z.literal('updated'), value: z.iso.datetime({ precision: 3 }), id: cursorIdSchema }),
	z.object({ sort: z.literal('name'), value: cursorTextSchema, id: cursorIdSchema }),
])

function decodeSearchCursor(cursor: string, sort: NotebooksSearchQuery['sort']) {
	const bytes = Buffer.from(cursor, 'base64url')
	if (bytes.toString('base64url') !== cursor) {
		throw new BadRequestException('Invalid notebook search cursor')
	}

	let data: unknown
	try {
		data = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes))
	} catch {
		throw new BadRequestException('Invalid notebook search cursor')
	}

	const result = searchCursorSchema.safeParse(data)
	if (!result.success || result.data.sort !== sort) {
		throw new BadRequestException('Invalid notebook search cursor')
	}
	return result.data
}

function afterSearchCursor(cursor: z.infer<typeof searchCursorSchema>): Prisma.NotebookWhereInput {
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
export class NotebooksService {
	constructor(
		private readonly notebooks: NotebookRepository,
		private readonly access: AccessService,
		private readonly members: MembersService,
		private readonly boards: BoardsClient,
		private readonly collab: CollabClient,
	) {}

	private async invalidate(id: string) {
		try {
			const pages = await this.notebooks.activePages(id)
			await this.collab.invalidatePages(pages.map(page => page.id))
		} catch (error) {
			// Права уже изменены. При недоступности Collab остаётся периодическая проверка.
			console.warn('Failed to disconnect notebook clients', error)
		}
	}

	async getAll(query: NotebooksQuery, userId?: string) {
		const { workspaceId, limit } = query
		const visibility = await this.listVisibility(workspaceId, userId)
		const where = visibility ? { AND: [{ workspaceId }, visibility] } : { workspaceId }
		const notebooks = await this.notebooks.findMany({ where, take: limit })

		return this.withAccess(notebooks, userId)
	}

	async search(query: NotebooksSearchQuery, userId?: string): Promise<NotebooksSearchResponse> {
		const { access, cursor, limit, q, sort, workspaceId } = query
		const boundary = cursor === undefined ? undefined : afterSearchCursor(decodeSearchCursor(cursor, sort))
		const conditions: Prisma.NotebookWhereInput[] = []
		if (query.profileId) {
			if (!userId) return { items: [], nextCursor: null }
			const participation = await Promise.all(
				[...new Set([userId, query.profileId])].map(async participant => ({
					OR: [
						{ ownerId: participant },
						{ members: { some: { userId: participant } } },
						{ workspaceId: { in: await this.boards.participantWorkspaceIds(userId, participant) } },
					],
				})),
			)
			conditions.push(...participation)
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
			conditions.push({ accessLevel: { not: NotebookAccessLevel.private } })
		}

		const visibility = await this.listVisibility(workspaceId, userId)
		if (visibility) {
			const inherited = !workspaceId && !access ? await this.boards.visibleWorkspaceIds(userId) : []
			conditions.push(inherited.length ? { OR: [visibility, { workspaceId: { in: inherited } }] } : visibility)
		}
		if (boundary) conditions.push(boundary)

		const where: Prisma.NotebookWhereInput = {}
		if (workspaceId) where.workspaceId = workspaceId
		if (conditions.length) where.AND = conditions
		if (q) {
			// PostgreSQL использует LIKE для contains. Ищем эти символы буквально.
			where.name = { contains: q.replace(/[\\%_]/g, '\\$&'), mode: 'insensitive' }
		}

		const notebooks = await this.notebooks.search({
			where,
			orderBy: searchOrderBy[sort],
			take: limit + 1,
		})

		const page = notebooks.slice(0, limit)
		const last = notebooks.length > limit ? page.at(-1) : undefined
		const nextCursor = last
			? Buffer.from(
					JSON.stringify({
						sort,
						value: sort === 'name' ? last.name : last.updatedAt.toISOString(),
						id: last.id,
					}),
				).toString('base64url')
			: null

		const items = await this.withAccess(page.map(({ _count, pages, ...notebook }) => notebook), userId)
		return {
			items: items.map((item, index) => ({
				...item,
				pageCount: page[index]._count.pages,
				pageTitles: page[index].pages.map(({ title }) => title),
			})),
			nextCursor,
		}
	}

	async getOne(id: string, userId?: string) {
		const notebook = await this.notebooks.findById(id)
		if (!notebook) throw new NotFoundException('Notebook not found')

		const accessRole = await this.access.toNotebook(notebook, userId)
		if (AccessRole[accessRole] < AccessRole.VIEWER) throw new ForbiddenException()

		const [members] = await this.members.enrich([notebook.members])
		return { notebook: { ...notebook, members }, accessRole }
	}

	async create(data: CreateNotebookDto, userId: string) {
		const workspaceRole = await this.boards.getWorkspaceAccess(data.workspaceId, userId)
		if (AccessRole[workspaceRole] < AccessRole.ADMIN) throw new ForbiddenException()

		const notebook = await this.notebooks.create({
			name: data.name,
			workspaceId: data.workspaceId,
			accessLevel: data.accessLevel,
			ownerId: userId,
			pages: { create: { title: '', position: 1, createdBy: userId } },
		})

		return { notebook: { ...notebook, members: [] }, accessRole: 'OWNER' as const }
	}

	async update(id: string, data: UpdateNotebookDto, userId: string) {
		const accessRole = await this.requireRole(id, userId, AccessRole.ADMIN)
		if (data.ownerId && AccessRole[accessRole] < AccessRole.OWNER)
			throw new ForbiddenException()

		await this.members.assertExist([
			...(data.members ?? []).map(member => member.userId),
			...(data.ownerId ? [data.ownerId] : []),
		])

		const updated = await this.notebooks.update(
			id,
			{ name: data.name, accessLevel: data.accessLevel, ownerId: data.ownerId },
			data.members,
		)
		if (data.accessLevel || data.members || data.ownerId) await this.invalidate(id)
		const [members] = await this.members.enrich([updated.members])

		return { notebook: { ...updated, members }, accessRole }
	}

	trashed(actor: string) {
		return this.notebooks.trashed(actor)
	}

	async restore(id: string, actor: string) {
		return this.notebooks.restore(id, actor).catch(missingMaterial)
	}

	private async requireOwner(id: string, actor: string) {
		const resource = await this.notebooks.findById(id)
		if (!resource || resource.ownerId !== actor) throw new ForbiddenException()
	}

	async move(id: string, actor: string, workspaceId: string) {
		await this.requireOwner(id, actor)
		const role = await this.boards.getWorkspaceAccess(workspaceId, actor)
		if (AccessRole[role] < AccessRole.ADMIN) throw new ForbiddenException()
		const moved = await this.notebooks.move(id, actor, workspaceId).catch(missingMaterial)
		await this.invalidate(id)
		return moved
	}

	async invite(id: string, actor: string, recipientId: string) {
		await this.requireOwner(id, actor)
		if (recipientId === actor) throw new BadRequestException('Cannot invite yourself')
		await this.members.assertExist([recipientId])
		return this.notebooks.invite(id, actor, recipientId).catch(missingMaterial)
	}

	async invitations(actor: string) {
		const invitations = (await this.notebooks.invitations(actor))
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
		const result = await this.notebooks.accept(id, actor)
		if (!result) throw new NotFoundException('Invitation not found')
		return result
	}

	dismiss(id: string, actor: string) {
		return this.notebooks.dismiss(id, actor)
	}

	async remove(id: string, userId: string) {
		await this.requireOwner(id, userId)
		const accessRole = 'OWNER' as const
		const removed = await this.notebooks.remove(id, userId).catch(missingMaterial)
		await this.invalidate(id)
		const [members] = await this.members.enrich([removed.members])

		return { notebook: { ...removed, members }, accessRole }
	}

	private async listVisibility(
		workspaceId?: string,
		userId?: string,
	): Promise<Prisma.NotebookWhereInput | undefined> {
		if (workspaceId && (await this.boards.getWorkspaceAccess(workspaceId, userId)) !== 'NONE') {
			return undefined
		}
		return this.access.visibleNotebooks(userId)
	}

	private async withAccess(
		notebooks: Awaited<ReturnType<NotebookRepository['findMany']>>,
		userId?: string,
	): Promise<NotebookWithAccess[]> {
		const enriched = await this.members.enrich(notebooks.map(notebook => notebook.members))

		return Promise.all(
			notebooks.map(async (notebook, index) => ({
				notebook: { ...notebook, members: enriched[index] },
				accessRole: await this.access.toNotebook(notebook, userId),
			})),
		)
	}

	private async requireRole(id: string, userId: string, minimum: number) {
		const notebook = await this.notebooks.findById(id)
		if (!notebook) throw new NotFoundException('Notebook not found')

		const accessRole = await this.access.toNotebook(notebook, userId)
		if (AccessRole[accessRole] < minimum) throw new ForbiddenException()
		return accessRole
	}
}
