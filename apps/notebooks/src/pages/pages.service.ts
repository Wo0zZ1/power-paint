import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common'
import { AccessRole } from '@power-paint/contracts'
import type {
	AccessRole as AccessRoleType,
	CreateNotebookPageData,
	NotebookPageMutation,
	ReorderNotebookPagesData,
	UpdateNotebookPageData,
} from '@power-paint/contracts'

import { NotebooksService } from '../notebooks/notebooks.service'

import { NotebookPageRepository } from './notebook-page.repository'

@Injectable()
export class PagesService {
	constructor(
		private readonly pages: NotebookPageRepository,
		private readonly notebooks: NotebooksService,
	) {}

	async list(notebookId: string, userId?: string) {
		await this.notebooks.getOne(notebookId, userId)
		return this.pages.findMany(notebookId)
	}

	async deleted(notebookId: string, userId: string) {
		await this.requireRole(notebookId, userId, AccessRole.EDITOR)
		return this.pages.findDeleted(notebookId)
	}

	async create(notebookId: string, data: CreateNotebookPageData, userId: string) {
		await this.requireRole(notebookId, userId, AccessRole.EDITOR)
		return this.pages.createPage(notebookId, data, userId)
	}

	async exists(id: string) {
		// В корзине содержимое по-прежнему нужно для восстановления.
		return Boolean(await this.pages.findById(id))
	}

	async getOne(id: string, userId?: string) {
		const page = await this.pages.findById(id)
		if (!page || page.deletedAt) throw new NotFoundException('Page not found')
		const { accessRole } = await this.notebooks.getOne(page.notebookId, userId)
		return { page, accessRole }
	}

	async rename(id: string, data: UpdateNotebookPageData, userId: string) {
		const page = await this.pages.findById(id)
		if (!page) throw new NotFoundException('Page not found')
		await this.requireRole(page.notebookId, userId, AccessRole.EDITOR)
		return this.pages.renamePage(id, data)
	}

	async remove(id: string, data: NotebookPageMutation, userId: string) {
		const page = await this.pages.findById(id)
		if (!page) throw new NotFoundException('Page not found')
		await this.requireRole(page.notebookId, userId, AccessRole.EDITOR)
		return this.pages.setDeleted(id, data, true)
	}

	async restore(id: string, data: NotebookPageMutation, userId: string) {
		const page = await this.pages.findById(id)
		if (!page) throw new NotFoundException('Page not found')
		await this.requireRole(page.notebookId, userId, AccessRole.EDITOR)
		return this.pages.setDeleted(id, data, false)
	}

	async reorder(notebookId: string, data: ReorderNotebookPagesData, userId: string) {
		await this.requireRole(notebookId, userId, AccessRole.EDITOR)
		return this.pages.reorderPages(notebookId, data)
	}

	async getAccess(id: string, userId?: string): Promise<AccessRoleType> {
		const page = await this.pages.findById(id)
		if (!page || page.deletedAt) return 'NONE'

		try {
			const { accessRole } = await this.notebooks.getOne(page.notebookId, userId)
			return accessRole
		} catch {
			return 'NONE'
		}
	}

	private async requireRole(notebookId: string, userId: string, minimum: number) {
		const { accessRole } = await this.notebooks.getOne(notebookId, userId)
		if (AccessRole[accessRole] < minimum) throw new ForbiddenException()
		return accessRole
	}
}
