import { randomUUID } from 'node:crypto'

import { Injectable } from '@nestjs/common'
import type { Prisma } from '@power-paint/db'

import { PrismaService } from '../prisma.service'

import { getAutomaticVersionDueAt } from './automatic-version-due-at'

export interface SnapshotClaim {
	pageId: string
	userId: string | null
	lease: string
	revision: number
}

@Injectable()
export class VersionJobsRepository {
	constructor(private readonly prisma: PrismaService) {}

	async accept(pageId: string, userId?: string, sequence?: bigint, persistedAt = new Date()) {
		await this.prisma.client.$transaction(async tx => {
			const [page] = await tx.$queryRaw<{ id: string }[]>`
				SELECT id FROM notebooks.notebook_page WHERE id = ${pageId} AND deleted_at IS NULL FOR UPDATE
			`
			if (!page) return

			await tx.$queryRaw`SELECT page_id FROM notebooks.version_job WHERE page_id = ${pageId} FOR UPDATE`
			const job = await tx.versionJob.findUnique({ where: { pageId } })
			if (job && sequence !== undefined && sequence <= job.sequence) return
			if (job?.ignoreBefore && persistedAt < job.ignoreBefore) return

			const firstChange = job?.firstChange && job.firstChange < persistedAt ? job.firstChange : persistedAt
			const lastChange = job?.lastChange && job.lastChange > persistedAt ? job.lastChange : persistedAt
			const data = {
				sequence,
				firstChange,
				lastChange,
				userId: userId ?? null,
				nextChange: job?.lease ? job.nextChange ?? persistedAt : null,
				availableAt: job?.lease || job?.attempts ? job.availableAt : getAutomaticVersionDueAt(firstChange, lastChange),
			}
			await tx.versionJob.upsert({ where: { pageId }, create: { pageId, ...data }, update: data })
		})
	}

	async claim(): Promise<SnapshotClaim[]> {
		return this.prisma.client.$queryRaw<SnapshotClaim[]>`
			WITH due AS (
				SELECT j.page_id, p.revision FROM notebooks.version_job j
				JOIN notebooks.notebook_page p ON p.id = j.page_id
				WHERE j.available_at <= clock_timestamp() AND p.deleted_at IS NULL
				ORDER BY j.available_at LIMIT 8 FOR UPDATE OF j SKIP LOCKED
			)
			UPDATE notebooks.version_job j SET lease = ${randomUUID()}, next_change = NULL,
				available_at = clock_timestamp() + interval '30 seconds'
			FROM due WHERE j.page_id = due.page_id
			RETURNING j.page_id AS "pageId", j.user_id AS "userId", j.lease, due.revision
		`
	}

	async retry({ pageId, lease }: SnapshotClaim) {
		await this.prisma.client.$executeRaw`
			UPDATE notebooks.version_job SET lease = NULL, next_change = NULL, attempts = attempts + 1,
				available_at = clock_timestamp() + interval '1 second' * power(2, least(attempts, 6))
			WHERE page_id = ${pageId} AND lease = ${lease}
		`
	}
}

// Вызывается под блокировкой страницы в той же транзакции, что и запись версии.
export async function finishSnapshot(tx: Prisma.TransactionClient, claim: SnapshotClaim) {
	const { pageId, lease, revision } = claim
	const [job] = await tx.$queryRaw<{ next: Date | null; last: Date }[]>`
		SELECT j.next_change AS next, j.last_change AS last FROM notebooks.version_job j
		JOIN notebooks.notebook_page p ON p.id = j.page_id
		WHERE j.page_id = ${pageId} AND j.lease = ${lease} AND j.available_at > clock_timestamp()
			AND p.revision = ${revision} AND p.deleted_at IS NULL FOR UPDATE OF j
	`
	if (!job) return false
	await tx.versionJob.update({
		where: { pageId },
		data: {
			lease: null,
			attempts: 0,
			firstChange: job.next,
			lastChange: job.next ? job.last : null,
			nextChange: null,
			availableAt: job.next ? getAutomaticVersionDueAt(job.next, job.last) : null,
		},
	})
	return true
}
