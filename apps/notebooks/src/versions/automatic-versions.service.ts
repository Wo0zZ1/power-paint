import { Injectable, Logger, NotFoundException } from '@nestjs/common'
import type { OnModuleDestroy, OnModuleInit } from '@nestjs/common'

import { PageVersionsRepository } from './page-versions.repository'
import { VersionJobsRepository, type SnapshotClaim } from './version-jobs.repository'
import { VersionsService } from './versions.service'

const RETENTION_SWEEP_MS = 24 * 60 * 60 * 1000

@Injectable()
export class AutomaticVersionsService implements OnModuleInit, OnModuleDestroy {
	private readonly logger = new Logger(AutomaticVersionsService.name)
	private timer?: NodeJS.Timeout
	private retentionTimer?: NodeJS.Timeout
	private stopped = false

	constructor(
		private readonly versions: VersionsService,
		private readonly repository: PageVersionsRepository,
		private readonly jobs: VersionJobsRepository,
	) {}

	onModuleInit() {
		void this.poll()
		void this.pruneExpired()
		this.retentionTimer = setInterval(() => void this.pruneExpired(), RETENTION_SWEEP_MS)
		this.retentionTimer.unref()
	}

	onModuleDestroy() {
		this.stopped = true
		clearInterval(this.retentionTimer)
		clearTimeout(this.timer)
	}

	changed(pageId: string, userId?: string, sequence?: bigint, persistedAt?: Date) {
		return this.jobs.accept(pageId, userId, sequence, persistedAt)
	}

	private async poll() {
		try {
			const claims = await this.jobs.claim()
			await Promise.all(claims.map(claim => this.capture(claim)))
		} catch (error) {
			this.logger.warn(`Failed to process version jobs: ${String(error)}`)
		} finally {
			if (!this.stopped) {
				this.timer = setTimeout(() => void this.poll(), 1000)
				this.timer.unref()
			}
		}
	}

	private async capture(claim: SnapshotClaim) {
		try {
			await this.versions.captureAutomatic(claim)
		} catch (error) {
			if (error instanceof NotFoundException) return
			this.logger.warn(`Failed to capture page version for ${claim.pageId}: ${String(error)}`)
			await this.jobs.retry(claim)
		}
	}

	private async pruneExpired() {
		try {
			await this.repository.pruneExpired()
		} catch (error) {
			this.logger.warn(`Failed to prune page versions: ${String(error)}`)
		}
	}
}
