import { Injectable, NotFoundException } from '@nestjs/common'
import type { Prisma } from '@power-paint/db'

import { PageConflictError } from '../pages/notebook-page.repository'
import { PrismaService } from '../prisma.service'
import { finishSnapshot, type SnapshotClaim } from './version-jobs.repository'

const MAX_AUTOMATIC = 50
const RETENTION_MS = 30 * 24 * 60 * 60 * 1000
const retentionCutoff = () => new Date(Date.now() - RETENTION_MS)

const metadata = {
	id: true,
	pageId: true,
	type: true,
	name: true,
	createdBy: true,
	createdAt: true,
} satisfies Prisma.PageVersionSelect

const newestFirst = [{ createdAt: 'desc' }, { id: 'desc' }] satisfies Prisma.PageVersionOrderByWithRelationInput[]

@Injectable()
export class PageVersionsRepository {
	constructor(private readonly prisma: PrismaService) {}

	list(pageId: string) {
		return this.prisma.client.pageVersion.findMany({
			where: { pageId, OR: [{ type: 'named' }, { createdAt: { gte: retentionCutoff() } }] },
			select: metadata,
			orderBy: newestFirst,
		})
	}

	find(pageId: string, id: string) {
		return this.prisma.client.pageVersion.findFirst({
			where: { id, pageId, OR: [{ type: 'named' }, { createdAt: { gte: retentionCutoff() } }] },
		})
	}

	saveNamed(pageId: string, state: Uint8Array, createdBy: string, name: string) {
		return this.prisma.client.$transaction(async transaction => {
			await this.lockPage(transaction, pageId)
			return transaction.pageVersion.create({
				data: { pageId, type: 'named', name, state: Uint8Array.from(state), createdBy },
				select: metadata,
			})
		})
	}

	saveAutomatic(pageId: string, state: Uint8Array, createdBy: string, claim?: SnapshotClaim) {
		return this.prisma.client.$transaction(async transaction => {
			await this.lockPage(transaction, pageId)
			if (claim && !(await finishSnapshot(transaction, claim))) return
			const previous = await transaction.pageVersion.findFirst({
				where: { pageId },
				orderBy: newestFirst,
				select: { state: true },
			})
			if (previous && Buffer.from(state).equals(previous.state)) return
			await this.insertAutomatic(transaction, pageId, state, createdBy)
		})
	}

	async reserveRestore(pageId: string, revision: number, state: Uint8Array, createdBy: string) {
		return this.prisma.client.$transaction(async transaction => {
			const updated = await transaction.notebookPage.updateMany({
				where: { id: pageId, revision, deletedAt: null },
				data: { revision: { increment: 1 } },
			})
			const page = await transaction.notebookPage.findUnique({ where: { id: pageId } })
			if (!page || page.deletedAt) throw new NotFoundException('Page not found')
			if (!updated.count) throw new PageConflictError(page)

			await this.insertAutomatic(transaction, pageId, state, createdBy)
			return page
		})
	}

	saveRestored(pageId: string, state: Uint8Array, createdBy: string) {
		return this.prisma.client.$transaction(async transaction => {
			await this.lockPage(transaction, pageId)
			return this.insertAutomatic(transaction, pageId, state, createdBy)
		})
	}

	pruneExpired() {
		return this.prisma.client.pageVersion.deleteMany({
			where: { type: 'automatic', createdAt: { lt: retentionCutoff() } },
		})
	}

	private async lockPage(transaction: Prisma.TransactionClient, pageId: string) {
		// Один автор снимка на страницу, включая параллельные экземпляры notebooks.
		const pages = await transaction.$queryRaw<{ id: string }[]>`
			SELECT id FROM "notebooks"."notebook_page"
			WHERE id = ${pageId} AND deleted_at IS NULL
			FOR UPDATE
		`
		if (!pages.length) throw new NotFoundException('Page not found')
	}

	private async insertAutomatic(
		transaction: Prisma.TransactionClient,
		pageId: string,
		state: Uint8Array,
		createdBy: string,
	) {
		const version = await transaction.pageVersion.create({
			data: { pageId, type: 'automatic', name: null, state: Uint8Array.from(state), createdBy },
			select: metadata,
		})
		const overflow = await transaction.pageVersion.findMany({
			where: { pageId, type: 'automatic' },
			orderBy: newestFirst,
			skip: MAX_AUTOMATIC,
			select: { id: true },
		})
		await transaction.pageVersion.deleteMany({
			where: {
				pageId,
				type: 'automatic',
				OR: [
					{ createdAt: { lt: retentionCutoff() } },
					{ id: { in: overflow.map(({ id }) => id) } },
				],
			},
		})
		return version
	}
}
