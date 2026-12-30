import { Injectable } from '@nestjs/common'
import { accountNotices, markNoticeRead, trashCutoff } from '@power-paint/db/client'
import type { MemberRole, Prisma } from '@power-paint/db'

import { PrismaService } from '../prisma.service'

// Превью хранятся как data-URL и весят много, поэтому в списки не попадают.
const withoutPreviews = {
	darkPreview: true,
	lightPreview: true,
} as const

@Injectable()
export class BoardRepository {
	constructor(private readonly prisma: PrismaService) {}

	findMany({
		where,
		take,
		orderBy = { updatedAt: 'desc' },
	}: {
		where: Prisma.BoardWhereInput
		take?: number
		orderBy?:
			| Prisma.BoardOrderByWithRelationInput
			| Prisma.BoardOrderByWithRelationInput[]
	}) {
		return this.prisma.client.board.findMany({
			where: { ...where, trash: null },
			omit: withoutPreviews,
			include: { members: true },
			take,
			orderBy,
		})
	}

	findStored(id: string) {
		return this.prisma.client.board.findUnique({ where: { id }, select: { id: true } })
	}

	findById(id: string) {
		return this.prisma.client.board.findUnique({
			where: { id, trash: null },
			omit: withoutPreviews,
			include: { members: true },
		})
	}

	async nameOrder(entries: { id: string; name: string }[]) {
		const values = entries.map((entry, position) => ({ ...entry, position }))
		const sorted = await this.prisma.client.$queryRaw<{ position: number }[]>`
			SELECT position
			FROM jsonb_to_recordset(${JSON.stringify(values)}::jsonb)
				AS candidate(id text, name text, position integer)
			ORDER BY name ASC, id ASC, position ASC
		`
		return sorted.map(({ position }) => position)
	}

	create(data: Prisma.BoardUncheckedCreateInput) {
		return this.prisma.client.board.create({
			data,
			omit: withoutPreviews,
			include: { members: true },
		})
	}

	update(
		id: string,
		data: Prisma.BoardUncheckedUpdateInput,
		members?: { userId: string; role: MemberRole }[],
	) {
		return this.prisma.client.board.update({
			where: { id, trash: null },
			omit: withoutPreviews,
			data: members ? { ...data, members: { deleteMany: {}, create: members } } : data,
			include: { members: true },
		})
	}

	remove(id: string, ownerId: string) {
		return this.prisma.client.board.update({
			where: { id, ownerId, trash: null },
			data: { trash: { create: {} } },
			include: { members: true },
			omit: withoutPreviews,
		})
	}

	notifications(actor: string, ids?: string[]) {
		return accountNotices(this.prisma.client, 'boards', actor, ids)
	}

	readNotice(actor: string, id: string) {
		return markNoticeRead(this.prisma.client, 'boards', actor, id)
	}

	commentNotifications(actor: string, ids?: string[]) {
		return this.prisma.client.boardCommentNotification.findMany({
			where: {
				recipientId: actor,
				board: { trash: null },
				...(ids && { id: { in: ids } }),
			},
			orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
			take: 50,
			select: {
				id: true,
				kind: true,
				boardId: true,
				threadId: true,
				createdAt: true,
				readAt: true,
				board: {
					select: {
						id: true,
						name: true,
						ownerId: true,
						workspaceId: true,
						accessLevel: true,
					},
				},
			},
		})
	}

	createCommentNotifications(
		boardId: string,
		threadId: string,
		messageId: string,
		recipients: Map<string, 'mention' | 'reply'>,
	) {
		if (!recipients.size) return
		return this.prisma.client.boardCommentNotification.createMany({
			skipDuplicates: true,
			data: Array.from(recipients, ([recipientId, kind]) => ({
				boardId,
				threadId,
				messageId,
				recipientId,
				kind,
			})),
		})
	}

	readCommentNotification(actor: string, id: string) {
		return this.prisma.client.boardCommentNotification.updateMany({
			where: { id, recipientId: actor, readAt: null },
			data: { readAt: new Date() },
		})
	}

	trashed(ownerId: string) {
		return this.prisma.client.board.findMany({
			where: { ownerId, trash: { deletedAt: { gt: trashCutoff() } } },
			select: { id: true, name: true, trash: { select: { deletedAt: true } } },
			orderBy: [{ trash: { deletedAt: 'desc' } }, { id: 'asc' }],
		})
	}

	restore(id: string, ownerId: string) {
		return this.prisma.client.board.update({
			where: { id, ownerId, trash: { deletedAt: { gt: trashCutoff() } } },
			data: { trash: { delete: true } },
			select: { id: true },
		})
	}

	move(id: string, ownerId: string, workspaceId: string) {
		return this.prisma.client.board.update({
			where: { id, ownerId, trash: null },
			data: { workspaceId },
			select: { id: true },
		})
	}

	invitations(actor: string) {
		return this.prisma.client.boardInvitation.findMany({
			where: { OR: [{ senderId: actor }, { recipientId: actor }], resource: { trash: null } },
			include: { resource: { select: { name: true, ownerId: true } } },
			orderBy: { createdAt: 'desc' },
		})
	}

	invite(id: string, ownerId: string, recipientId: string) {
		return this.prisma.client.board.update({
			where: { id, ownerId, trash: null, members: { none: { userId: recipientId } } },
			data: { invitations: { createMany: { data: { senderId: ownerId, recipientId }, skipDuplicates: true } } },
			select: { id: true },
		})
	}

	dismiss(id: string, actor: string) {
		return this.prisma.client.boardInvitation.deleteMany({
			where: { id, OR: [{ recipientId: actor }, { senderId: actor }] },
		})
	}

	accept(id: string, recipientId: string) {
		return this.prisma.client.$transaction(async tx => {
			const invite = await tx.boardInvitation.findFirst({ where: { id, recipientId } })
			if (!invite) return null
			const { resourceId, senderId } = invite
			const [row] = await tx.$queryRaw<{ owner_id: string }[]>`
				SELECT owner_id FROM boards.board WHERE id = ${resourceId} FOR UPDATE
			`
			if (row?.owner_id !== senderId) return null
			if (await tx.boardTrash.findUnique({ where: { resourceId } })) return null
			const result = await tx.boardInvitation.deleteMany({ where: { id, recipientId } })
			if (!result.count) return null
			await tx.boardMember.createMany({
				data: { boardId: resourceId, userId: recipientId, role: 'viewer' },
				skipDuplicates: true,
			})
			return { id: resourceId }
		})
	}

	findMeta(id: string) {
		return this.prisma.client.board.findUnique({
			where: { id, trash: null },
			select: { id: true, ownerId: true, workspaceId: true, accessLevel: true, name: true },
		})
	}

	findPreviews(id: string) {
		return this.prisma.client.board.findUnique({
			where: { id, trash: null },
			select: {
				id: true, workspaceId: true, ownerId: true, accessLevel: true,
				name: true, lightPreview: true, darkPreview: true,
			},
		})
	}

	savePreview(id: string, theme: 'dark' | 'light', dataUrl: string) {
		return this.prisma.client.board.update({
			where: { id, trash: null },
			data: theme === 'dark' ? { darkPreview: dataUrl } : { lightPreview: dataUrl },
		})
	}
}
