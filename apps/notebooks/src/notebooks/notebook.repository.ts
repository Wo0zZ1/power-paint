import { Injectable } from '@nestjs/common'
import { accountNotices, markNoticeRead, trashCutoff } from '@power-paint/db/client'
import type { NotebookMemberRole, Prisma } from '@power-paint/db'

import { PrismaService } from '../prisma.service'

@Injectable()
export class NotebookRepository {
	constructor(private readonly prisma: PrismaService) {}

	findMany({
		where,
		take,
		orderBy = { updatedAt: 'desc' },
	}: {
		where: Prisma.NotebookWhereInput
		take?: number
		orderBy?: Prisma.NotebookFindManyArgs['orderBy']
	}) {
		return this.prisma.client.notebook.findMany({
			where: { ...where, trash: null },
			include: { members: true },
			take,
			orderBy,
		})
	}

	search(args: { where: Prisma.NotebookWhereInput; take: number; orderBy: Prisma.NotebookFindManyArgs['orderBy'] }) {
		return this.prisma.client.notebook.findMany({
			...args,
			where: { ...args.where, trash: null },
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
		})
	}

	findById(id: string) {
		return this.prisma.client.notebook.findUnique({
			where: { id, trash: null },
			include: { members: true },
		})
	}

	create(data: Prisma.NotebookUncheckedCreateInput) {
		return this.prisma.client.notebook.create({ data, include: { members: true } })
	}

	update(
		id: string,
		data: Prisma.NotebookUncheckedUpdateInput,
		members?: { userId: string; role: NotebookMemberRole }[],
	) {
		return this.prisma.client.notebook.update({
			where: { id, trash: null },
			data: members ? { ...data, members: { deleteMany: {}, create: members } } : data,
			include: { members: true },
		})
	}

	remove(id: string, ownerId: string) {
		return this.prisma.client.notebook.update({
			where: { id, ownerId, trash: null },
			data: { trash: { create: {} } },
			include: { members: true },
		})
	}

	activePages(notebookId: string) {
		return this.prisma.client.notebookPage.findMany({
			where: { notebookId, deletedAt: null },
			select: { id: true },
		})
	}

	notifications(actor: string, ids?: string[]) {
		return accountNotices(this.prisma.client, 'notebooks', actor, ids)
	}

	readNotice(actor: string, id: string) {
		return markNoticeRead(this.prisma.client, 'notebooks', actor, id)
	}

	trashed(ownerId: string) {
		return this.prisma.client.notebook.findMany({
			where: { ownerId, trash: { deletedAt: { gt: trashCutoff() } } },
			select: { id: true, name: true, trash: { select: { deletedAt: true } } },
			orderBy: [{ trash: { deletedAt: 'desc' } }, { id: 'asc' }],
		})
	}

	restore(id: string, ownerId: string) {
		return this.prisma.client.notebook.update({
			where: { id, ownerId, trash: { deletedAt: { gt: trashCutoff() } } },
			data: { trash: { delete: true } },
			select: { id: true },
		})
	}

	move(id: string, ownerId: string, workspaceId: string) {
		return this.prisma.client.notebook.update({
			where: { id, ownerId, trash: null },
			data: { workspaceId },
			select: { id: true },
		})
	}

	invitations(actor: string) {
		return this.prisma.client.notebookInvitation.findMany({
			where: { OR: [{ senderId: actor }, { recipientId: actor }], resource: { trash: null } },
			include: { resource: { select: { name: true, ownerId: true } } },
			orderBy: { createdAt: 'desc' },
		})
	}

	invite(id: string, ownerId: string, recipientId: string) {
		return this.prisma.client.notebook.update({
			where: { id, ownerId, trash: null, members: { none: { userId: recipientId } } },
			data: { invitations: { createMany: { data: { senderId: ownerId, recipientId }, skipDuplicates: true } } },
			select: { id: true },
		})
	}

	dismiss(id: string, actor: string) {
		return this.prisma.client.notebookInvitation.deleteMany({
			where: { id, OR: [{ recipientId: actor }, { senderId: actor }] },
		})
	}

	accept(id: string, recipientId: string) {
		return this.prisma.client.$transaction(async tx => {
			const invite = await tx.notebookInvitation.findFirst({ where: { id, recipientId } })
			if (!invite) return null
			const { resourceId, senderId } = invite
			const [row] = await tx.$queryRaw<{ owner_id: string }[]>`
				SELECT owner_id FROM notebooks.notebook WHERE id = ${resourceId} FOR UPDATE
			`
			if (row?.owner_id !== senderId) return null
			if (await tx.notebookTrash.findUnique({ where: { resourceId } })) return null
			const result = await tx.notebookInvitation.deleteMany({ where: { id, recipientId } })
			if (!result.count) return null
			await tx.notebookMember.createMany({
				data: { notebookId: resourceId, userId: recipientId, role: 'viewer' },
				skipDuplicates: true,
			})
			return { id: resourceId }
		})
	}
}
