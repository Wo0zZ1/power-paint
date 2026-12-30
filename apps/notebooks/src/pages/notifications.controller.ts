import {
	Body,
	ConflictException,
	Controller,
	ForbiddenException,
	Get,
	Header,
	HttpCode,
	Param,
	ParseUUIDPipe,
	Post,
	Query,
	Put,
} from '@nestjs/common'
import { AccessRole, notificationLookupSchema } from '@power-paint/contracts'
import { createZodDto } from 'nestjs-zod'
import * as Y from 'yjs'
import { z } from 'zod'
import { BoardsClient } from '../clients/boards.client'
import { CollabClient } from '../clients/collab.client'
import { UsersClient } from '../clients/users.client'
import { CurrentUserId } from '../currentUserId.decorator'
import { NotebooksService } from '../notebooks/notebooks.service'
import { PrismaService } from '../prisma.service'
import { PagesService } from './pages.service'

class NotificationLookupDto extends createZodDto(notificationLookupSchema) {}

class NotificationSettingsDto extends createZodDto(
	z.strictObject({ mentions: z.boolean(), replies: z.boolean() }),
) {}

class MessageDto extends createZodDto(
	z.object({ threadId: z.uuid(), messageId: z.uuid() }),
) {}
const threadSchema = z.object({
	pageId: z.uuid(),
	messages: z.array(
		z.object({
			author: z.object({ id: z.uuid().nullable() }),
			id: z.uuid().optional(),
			text: z.string().max(2000).optional(),
		}),
	),
})

function uniqueNames(names: Map<string, string>) {
	const byName = new Map<string, string | null>()
	for (const [id, name] of names) {
		const key = name.trim().normalize().toLowerCase()
		if (key) byName.set(key, byName.has(key) ? null : id)
	}
	return byName
}

function comment(
	state: Uint8Array,
	pageId: string,
	{ threadId, messageId }: MessageDto,
	actor: string,
) {
	const doc = new Y.Doc()
	try {
		Y.applyUpdate(doc, state)
		const parsed = threadSchema.safeParse(
			doc.getMap('comments').toJSON()[threadId],
		)
		if (!parsed.success || parsed.data.pageId !== pageId)
			throw new ConflictException('Thread not synced')
		const { messages } = parsed.data
		const index = messages.findIndex((item) => item.id === messageId)
		const message = messages[index]
		if (!message?.text) throw new ConflictException('Comment not synced')
		if (message.author.id !== actor) throw new ForbiddenException()
		return {
			text: message.text,
			participants: new Set(
				messages.slice(0, index).map((item) => item.author.id),
			),
		}
	} finally {
		doc.destroy()
	}
}

@Controller('api/notebook-pages')
export class NotificationsController {
	constructor(
		private readonly db: PrismaService,
		private readonly pages: PagesService,
		private readonly notebooks: NotebooksService,
		private readonly collab: CollabClient,
		private readonly users: UsersClient,
		private readonly boards: BoardsClient,
	) {}

	private async audience(notebookId: string, actor: string) {
		const { notebook } = await this.notebooks.getOne(notebookId, actor)
		const names = new Map(
			notebook.members.map((member) => [member.userId, member.user.name]),
		)
		const inherited = await this.boards.workspaceParticipants(notebook.workspaceId)
		const ids = new Set([notebook.ownerId])
		if (inherited.includes(actor))
			for (const id of inherited) ids.add(id)
		const profiles = await this.users.getMany([...ids].filter(id => !names.has(id)))
		for (const [id, profile] of profiles) names.set(id, profile.name)
		return { names, participants: new Set([...inherited, ...names.keys()]) }
	}

	@Get(':id/mentions')
	@Header('Cache-Control', 'private, no-store')
	async mentions(@Param('id', ParseUUIDPipe) pageId: string, @CurrentUserId() actor: string) {
		const { page, accessRole } = await this.pages.getOne(pageId, actor)
		if (AccessRole[accessRole] < AccessRole.EDITOR) throw new ForbiddenException()
		const { names } = await this.audience(page.notebookId, actor)
		const unique = new Set(uniqueNames(names).values())
		return Array.from(names, ([id, name]) => ({ id, name: name.trim() }))
			.filter(({ id }) => id !== actor && unique.has(id))
	}

	@Post(':id/notifications')
	async publish(
		@Param('id', ParseUUIDPipe) pageId: string,
		@Body() dto: MessageDto,
		@CurrentUserId() actor: string,
	) {
		const { page, accessRole } = await this.pages.getOne(pageId, actor)
		if (AccessRole[accessRole] < AccessRole.EDITOR)
			throw new ForbiddenException()
		const { text, participants } = comment(
			await this.collab.getState(pageId),
			pageId,
			dto,
			actor,
		)
		if (!participants.size && !text.includes('@')) return
		const { names, participants: allowed } = await this.audience(page.notebookId, actor)
		const recipients = new Map<string, string>()
		for (const id of participants) {
			if (!id || id === actor) continue
			if (allowed.has(id)) recipients.set(id, 'reply')
		}
		const byName = uniqueNames(names)
		const candidates = [...byName.keys()].sort((a, b) => b.length - a.length)
		const normalized = text.normalize().toLowerCase()
		for (const token of normalized.matchAll(/(?:^|\s)@/gu)) {
			const tail = normalized.slice(token.index + token[0].length)
			const match = candidates.find(
				(name) =>
					tail.startsWith(name) &&
					!/^[\p{L}\p{N}_]/u.test(tail.slice(name.length)),
			)
			const recipient = match && byName.get(match)
			if (recipient && recipient !== actor) recipients.set(recipient, 'mention')
		}
		if (!recipients.size) return
		const settings = await this.db.client.notificationSettings.findMany({
			where: { userId: { in: [...recipients.keys()] } },
		})
		for (const { userId, mentions, replies } of settings) {
			const enabled = recipients.get(userId) === 'mention' ? mentions : replies
			if (!enabled) recipients.delete(userId)
		}
		if (!recipients.size) return
		await this.db.client.commentNotification.createMany({
			skipDuplicates: true,
			data: Array.from(recipients, ([recipientId, kind]) => ({
				pageId,
				threadId: dto.threadId,
				messageId: dto.messageId,
				recipientId,
				kind,
			})),
		})
	}

	@Get('notifications/preferences')
	@Header('Cache-Control', 'private, no-store')
	async preferences(@CurrentUserId() userId: string) {
		const settings = await this.db.client.notificationSettings.findUnique({
			where: { userId },
			select: { mentions: true, replies: true },
		})
		return settings ?? { mentions: true, replies: true }
	}

	@Put('notifications/preferences')
	@HttpCode(204)
	async setPreferences(@CurrentUserId() userId: string, @Body() data: NotificationSettingsDto) {
		const { mentions, replies } = data
		await this.db.client.notificationSettings.upsert({
			where: { userId },
			create: { userId, mentions, replies },
			update: { mentions, replies },
		})
	}

	@Get('notifications')
	@Header('Cache-Control', 'private, no-store')
	async list(
		@CurrentUserId() recipientId: string,
		@Query() lookup?: NotificationLookupDto,
	) {
		const rows = await this.db.client.commentNotification.findMany({
			where: {
				recipientId,
				page: { deletedAt: null },
				...(lookup?.ids && { id: { in: lookup.ids } }),
			},
			orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
			take: 50,
			select: {
				id: true,
				kind: true,
				threadId: true,
				pageId: true,
				createdAt: true,
				readAt: true,
				page: { select: { title: true, notebookId: true } },
			},
		})
		const permissions = new Map<string, boolean>()
		const visible = []
		for (const row of rows) {
			const key = row.page.notebookId
			if (!permissions.has(key))
				permissions.set(
					key,
					(await this.pages.getAccess(row.pageId, recipientId)) !== 'NONE',
				)
			if (permissions.get(key)) visible.push(row)
		}
		return visible
	}

	@Post('notifications/:id/read')
	async read(
		@Param('id', ParseUUIDPipe) id: string,
		@CurrentUserId() recipientId: string,
	) {
		await this.db.client.commentNotification.updateMany({
			where: { id, recipientId, readAt: null },
			data: { readAt: new Date() },
		})
	}
}
