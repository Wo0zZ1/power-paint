import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common'
import { AccessRole } from '@power-paint/contracts'
import type {
	CreateNamedPageVersionData,
	PageVersion,
	PageVersionPreview,
	PageVersionRestoreResult,
	RestorePageVersionData,
} from '@power-paint/contracts'

import { CollabClient } from '../clients/collab.client'
import { PageConflictError } from '../pages/notebook-page.repository'
import { PagesService } from '../pages/pages.service'

import { PageVersionsRepository } from './page-versions.repository'
import type { SnapshotClaim } from './version-jobs.repository'

@Injectable()
export class VersionsService {
	constructor(
		private readonly pages: PagesService,
		private readonly versions: PageVersionsRepository,
		private readonly collab: CollabClient,
	) {}

	async list(pageId: string, userId?: string): Promise<PageVersion[]> {
		await this.pages.getOne(pageId, userId)
		return this.versions.list(pageId)
	}

	async preview(pageId: string, id: string, userId?: string): Promise<PageVersionPreview> {
		await this.pages.getOne(pageId, userId)
		const { state, ...version } = await this.getVersion(pageId, id)
		const preview = await this.collab.preview(pageId, state)
		return { version, ...preview }
	}

	async create(
		pageId: string,
		{ name }: CreateNamedPageVersionData,
		userId: string,
	): Promise<PageVersion> {
		await this.requireEditor(pageId, userId)
		const state = await this.collab.getState(pageId)
		return this.versions.saveNamed(pageId, state, userId, name)
	}

	async captureAutomatic(claim: SnapshotClaim) {
		const { pageId, userId } = claim
		const state = await this.collab.getState(pageId)
		await this.versions.saveAutomatic(pageId, state, userId ?? 'system', claim)
	}

	async restore(
		pageId: string,
		id: string,
		{ expectedRevision }: RestorePageVersionData,
		userId: string,
	): Promise<PageVersionRestoreResult> {
		const currentPage = await this.requireEditor(pageId, userId)
		if (currentPage.revision !== expectedRevision) throw new PageConflictError(currentPage)

		const { state } = await this.getVersion(pageId, id)
		const current = await this.collab.getState(pageId)
		// Резервная копия должна пережить сетевую ошибку при вызове collab.
		const page = await this.versions.reserveRestore(pageId, expectedRevision, current, userId)
		const restored = await this.collab.restore(pageId, state, current, userId)
		if (!restored) {
			const latest = await this.pages.getOne(pageId, userId)
			throw new PageConflictError(latest.page)
		}

		const version = await this.versions.saveRestored(pageId, restored, userId)
		return { page, version }
	}

	private async requireEditor(pageId: string, userId: string) {
		if (!userId) throw new ForbiddenException()
		const { page, accessRole } = await this.pages.getOne(pageId, userId)
		if (AccessRole[accessRole] < AccessRole.EDITOR) throw new ForbiddenException()
		return page
	}

	private async getVersion(pageId: string, id: string) {
		const version = await this.versions.find(pageId, id)
		if (!version) throw new NotFoundException('Page version not found')
		return version
	}
}
