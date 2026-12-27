import { ForbiddenException } from '@nestjs/common'

import type { AccessService } from '../access/access.service'
import type { NotebooksService } from '../notebooks/notebooks.service'

import type { NotebookPageRepository } from './notebook-page.repository'
import { PagesService } from './pages.service'

const page = {
	id: 'page-1',
	notebookId: 'notebook-1',
	title: 'Page',
	position: 1,
	revision: 1,
	createdBy: 'user-1',
	createdAt: new Date('2026-01-01'),
	updatedAt: new Date('2026-01-01'),
	deletedAt: null,
}

describe('PagesService', () => {
	test('Скрытая страница остаётся доступной для восстановления копии', async () => {
		const findById = jest.fn().mockResolvedValueOnce({ ...page, deletedAt: new Date() }).mockResolvedValueOnce(null)
		const service = new PagesService({ findById } as never, {} as never)
		expect(await service.exists(page.id)).toBe(true)
		expect(await service.exists('missing')).toBe(false)
	})
	test('Запрещает viewer переименовывать страницу', async () => {
		const repository = { findById: jest.fn().mockResolvedValue(page) }
		const notebooks = {
			getOne: jest.fn().mockResolvedValue({ notebook: { id: page.notebookId }, accessRole: 'VIEWER' }),
		}
		const service = new PagesService(
			repository as unknown as NotebookPageRepository,
			notebooks as unknown as NotebooksService,
		)

		await expect(service.rename(page.id, {
			title: 'Renamed', expectedRevision: 1, operationId: 'operation-1',
		}, 'user-1')).rejects.toBeInstanceOf(ForbiddenException)
	})

	test('Удалённая или отсутствующая страница не имеет realtime доступа', async () => {
		const repository = {
			findById: jest.fn().mockResolvedValue({ ...page, deletedAt: new Date('2026-01-02') }),
		}
		const notebooks = { getOne: jest.fn() }
		const service = new PagesService(
			repository as unknown as NotebookPageRepository,
			notebooks as unknown as NotebooksService,
		)

		await expect(service.getAccess(page.id, 'user-1')).resolves.toBe('NONE')
		expect(notebooks.getOne).not.toHaveBeenCalled()

		repository.findById.mockResolvedValue(null)
		await expect(service.getAccess('missing', 'user-1')).resolves.toBe('NONE')
	})
})
