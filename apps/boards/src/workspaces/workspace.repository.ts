import { Injectable } from '@nestjs/common'
import { AccessLevel, WorkspaceType } from '@power-paint/db'
import { accessRecipients, type UpdateWorkspaceData } from '@power-paint/contracts'
import type { MemberRole, Prisma, Workspace, WorkspaceActivityKind } from '@power-paint/db'

import { PrismaService } from '../prisma.service'

const ACTIVITY_WINDOW_MS = 30 * 24 * 60 * 60 * 1000
export const activityCutoff = () => new Date(Date.now() - ACTIVITY_WINDOW_MS)

type WorkspaceSnapshot = Workspace & {
	members: { userId: string; role: MemberRole }[]
}

function activityChanges(before: WorkspaceSnapshot, data: UpdateWorkspaceData) {
	const kinds: WorkspaceActivityKind[] = []
	if (data.name !== undefined && before.name !== data.name) kinds.push('renamed')
	if (data.accessLevel !== undefined && before.accessLevel !== data.accessLevel)
		kinds.push('access_changed')
	if (data.ownerId !== undefined && before.ownerId !== data.ownerId)
		kinds.push('owner_changed')
	if (data.members) {
		const roles = new Map(before.members.map(member => [member.userId, member.role]))
		if (roles.size !== data.members.length ||
			data.members.some(member => roles.get(member.userId) !== member.role))
			kinds.push('members_changed')
	}
	return kinds
}

const withBoardsAndMembers = {
	boards: {
		where: { trash: null },
		omit: { darkPreview: true, lightPreview: true },
		include: { members: true },
	},
	members: true,
} as const

@Injectable()
export class WorkspaceRepository {
	constructor(private readonly prisma: PrismaService) {}

	findMany({
		where,
		take,
		cursor,
		sort,
	}: {
		sort?: 'name' | 'updated'
		where: Prisma.WorkspaceWhereInput
		take: number
		cursor?: string
	}) {
		return this.prisma.client.workspace.findMany({
			where,
			include: withBoardsAndMembers,
			take,
			...(cursor && { cursor: { id: cursor }, skip: 1 }),
			// id - второй ключ: при равном updatedAt порядок иначе не определён,
			// и курсор мог бы пропустить или повторить область.
			orderBy: sort === 'name' ? [{name:'asc'}, {id:'asc'}] : [{ updatedAt: 'desc' }, { id: 'desc' }],
		})
	}

	findVisibleIds(where: Prisma.WorkspaceWhereInput) {
		return this.prisma.client.workspace.findMany({ where, select: { id: true } })
	}

	findParticipants(id: string) {
		return this.prisma.client.workspace.findUnique({
			where: { id },
			select: { ownerId: true, members: { select: { userId: true } } },
		})
	}

	findMeta(id: string) {
		return this.prisma.client.workspace.findUnique({
			where: { id },
			select: { name: true },
		})
	}

	findById(id: string) {
		return this.prisma.client.workspace.findUnique({
			where: { id },
			include: withBoardsAndMembers,
		})
	}

	async hasPersonal(ownerId: string) {
		const personal = await this.prisma.client.workspace.findFirst({
			where: { ownerId, type: WorkspaceType.personal },
			select: { id: true },
		})

		return Boolean(personal)
	}

	// Личную область заводят и обработчик события, и восстановление при чтении,
	// иногда одновременно. Вторую не даёт создать уникальный индекс, а
	// skipDuplicates превращает повтор в пустую вставку вместо ошибки.
	createPersonal({ ownerId, name }: { ownerId: string; name: string }) {
		return this.prisma.client.workspace.createMany({
			data: {
				ownerId,
				name: `${name}'s Workspace`,
				type: WorkspaceType.personal,
				accessLevel: AccessLevel.private,
			},
			skipDuplicates: true,
		})
	}

	welcome(userId: string) {
		return this.prisma.client.boardNotice.createMany({
			data: { recipientId: userId, kind: 'welcome', welcomeFor: userId },
			skipDuplicates: true,
		})
	}

	findPlainById(id: string, withMembers = false) {
		return this.prisma.client.workspace.findUnique({
			where: { id },
			include: { members: withMembers },
		})
	}

	findActivity(
		id: string,
		userId: string,
		limit: number,
		cursor?: { createdAt: Date; id: string },
	) {
		return this.prisma.client.workspace.findFirst({
			where: {
				id,
				type: WorkspaceType.team,
				OR: [{ ownerId: userId }, { members: { some: { userId } } }],
			},
			select: {
				activity: {
					select: { id: true, actorId: true, createdAt: true, kind: true },
					where: {
						createdAt: { gte: activityCutoff() },
						...(cursor && {
							OR: [
								{ createdAt: { lt: cursor.createdAt } },
								{ createdAt: cursor.createdAt, id: { lt: cursor.id } },
							],
						}),
					},
					orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
					take: limit + 1,
				},
			},
		})
	}

	create(data: Prisma.WorkspaceUncheckedCreateInput) {
		return this.prisma.client.workspace.create({
			data: {
				...data,
				activity: { create: { actorId: data.ownerId, kind: 'created' } },
			},
			include: withBoardsAndMembers,
		})
	}

	update(before: WorkspaceSnapshot, changes: UpdateWorkspaceData, actorId: string) {
		const { members, name, accessLevel, ownerId } = changes
		const kinds = activityChanges(before, changes)
		const recipients = accessRecipients(before, changes)
		return this.prisma.client.workspace.update({
			where: { id: before.id, updatedAt: before.updatedAt },
			data: {
				// Изменение только связей не гарантирует обновления @updatedAt родителя.
				updatedAt: new Date(Math.max(Date.now(), before.updatedAt.getTime() + 1)),
				name,
				accessLevel,
				ownerId,
				...(members && { members: { deleteMany: {}, create: members } }),
				...(recipients.length && {
					notices: { create: recipients.map(recipientId => ({ recipientId, kind: 'workspace_access' })) },
				}),
				activity: {
					create: kinds.map(kind => ({ actorId, kind })),
					deleteMany: { createdAt: { lt: activityCutoff() } },
				},
			},
			include: withBoardsAndMembers,
		})
	}

	remove(id: string) {
		return this.prisma.client.workspace.delete({
			where: { id, boards: { none: { trash: { isNot: null } } } },
			include: withBoardsAndMembers,
		})
	}
}
