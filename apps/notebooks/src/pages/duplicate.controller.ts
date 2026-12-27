import { randomUUID } from 'node:crypto'
import {
	Body,
	Controller,
	ForbiddenException,
	Param,
	ParseUUIDPipe,
	Post,
	ServiceUnavailableException,
} from '@nestjs/common'
import { AccessRole } from '@power-paint/contracts'
import type { Attachment, Prisma } from '@power-paint/db'
import * as Y from 'yjs'
import { BoardsClient } from '../clients/boards.client'
import { CollabClient } from '../clients/collab.client'
import { CurrentUserId } from '../currentUserId.decorator'
import { CreateNotebookDto } from '../notebooks/notebook.dto'
import { PrismaService } from '../prisma.service'
import { recheckPages } from './recheck-pages'
import { PagesService } from './pages.service'

export function copyPage(
	state: Uint8Array,
	original: string,
	id: string,
	files: Attachment[],
) {
	const source = new Y.Doc()
	const target = new Y.Doc()
	try {
		Y.applyUpdate(source, state)
		const content = source.getXmlFragment('content')
		const copied = new Map<string, Prisma.AttachmentCreateManyPageInput>()
		const nodes = Array.from(content.createTreeWalker(() => true))
		for (const node of nodes) {
			if (
				!(node instanceof Y.XmlElement) ||
				!['notebookImage', 'notebookFile'].includes(node.nodeName)
			)
				continue
			const file = files.find(
				(item) => item.id === node.getAttribute('attachmentId'),
			)
			if (!file || node.getAttribute('pageId') !== original) {
				const parent = node.parent
				if (parent instanceof Y.XmlFragment)
					parent.delete(parent.toArray().indexOf(node), 1)
				continue
			}
			const { providerFileKey, name, size, mimeType, uploadedBy } = file
			const copy = copied.get(file.id) ?? {
				id: randomUUID(),
				providerFileKey,
				name,
				size,
				mimeType,
				uploadedBy,
				verified: true,
			}
			copied.set(file.id, copy)
			node.setAttribute('attachmentId', copy.id!)
			node.setAttribute('pageId', id)
		}
		target.getXmlFragment('content').push(
			content
				.toArray()
				.filter(
					(node) => node instanceof Y.XmlElement || node instanceof Y.XmlText,
				)
				.map((node) => node.clone()),
		)
		return {
			state: Y.encodeStateAsUpdate(target),
			attachments: [...copied.values()],
		}
	} finally {
		target.destroy()
		source.destroy()
	}
}

// Оставляем запас до проверки неопубликованных копий в Collab через сутки.
const COPY_TIMEOUT_MS = 60 * 60 * 1000

@Controller('api/notebooks')
export class DuplicateController {
	constructor(
		private readonly db: PrismaService,
		private readonly pages: PagesService,
		private readonly boards: BoardsClient,
		private readonly collab: CollabClient,
	) {}
	@Post(':id/duplicate')
	async duplicate(
		@Param('id', ParseUUIDPipe) source: string,
		@Body() data: CreateNotebookDto,
		@CurrentUserId() actor: string,
	) {
		const role = await this.boards.getWorkspaceAccess(data.workspaceId, actor)
		if (AccessRole[role] < AccessRole.ADMIN) throw new ForbiddenException()
		const pages = await this.pages.list(source, actor)
		const deadline = Date.now() + COPY_TIMEOUT_MS
		const ids = new Map(pages.map((page) => [page.id, randomUUID()]))
		const copies: Prisma.NotebookPageUncheckedCreateWithoutNotebookInput[] = []
		for (const page of pages) {
			const id = ids.get(page.id)!
			const state = await this.collab.getState(page.id)
			const files = await this.db.client.attachment.findMany({
				where: { pageId: page.id, verified: true },
			})
			const copy = copyPage(state, page.id, id, files)
			await this.collab.seedCopy(id, copy.state)
			if (Date.now() >= deadline)
				throw new ServiceUnavailableException('Notebook copy timed out')
			copies.push({
				id,
				title: page.title,
				position: page.position,
				createdBy: actor,
				attachments: { createMany: { data: copy.attachments } },
			})
		}
		if (!copies.length)
			copies.push({ title: '', position: 1, createdBy: actor })
		const destination = await this.boards.getWorkspaceAccess(data.workspaceId, actor)
		if (AccessRole[destination] < AccessRole.ADMIN) throw new ForbiddenException()
		await recheckPages(this.pages, source, actor, pages)
		const notebook = await this.db.client.$transaction(async (tx) => {
			const created = await tx.notebook.create({
				data: {
					ownerId: actor,
					name: data.name,
					workspaceId: data.workspaceId,
					accessLevel: 'private',
					pages: { create: copies },
				},
				include: { members: true },
			})
			for (const page of pages) {
				if (page.parentId && ids.has(page.parentId))
					await tx.notebookPage.update({
						where: { id: ids.get(page.id)! },
						data: { parentId: ids.get(page.parentId)! },
					})
			}
			return created
		})
		return { notebook, accessRole: 'OWNER' }
	}
}
