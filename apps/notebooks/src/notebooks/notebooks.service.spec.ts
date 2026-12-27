import { ForbiddenException, NotFoundException } from '@nestjs/common'

import type { AccessService } from '../access/access.service'
import type { BoardsClient } from '../clients/boards.client'
import type { MembersService } from '../members.service'

import type { NotebookRepository } from './notebook.repository'
import { NotebooksService } from './notebooks.service'

const notebook = {
	id: 'notebook-1',
	workspaceId: 'workspace-1',
	ownerId: 'owner-1',
	name: 'Notebook',
	accessLevel: 'private' as const,
	createdAt: new Date('2026-01-01'),
	updatedAt: new Date('2026-01-01'),
	members: [],
}

const createService = () => {
	const repository = {
		activePages: jest.fn().mockResolvedValue([{ id: 'page' }]),
		findMany: jest.fn().mockResolvedValue([notebook]),
		findById: jest.fn().mockResolvedValue(notebook),
		create: jest.fn().mockResolvedValue(notebook),
		update: jest.fn().mockResolvedValue(notebook),
		remove: jest.fn().mockResolvedValue(notebook),
	}
	const access = { toNotebook: jest.fn().mockResolvedValue('OWNER') }
	const members = {
		enrich: jest.fn().mockResolvedValue([[]]),
		assertExist: jest.fn().mockResolvedValue(undefined),
	}
	const boards = { getWorkspaceAccess: jest.fn().mockResolvedValue('ADMIN') }
	const invalidatePages = jest.fn()
	const service = new NotebooksService(
		repository as unknown as NotebookRepository,
		access as unknown as AccessService,
		members as unknown as MembersService,
		boards as unknown as BoardsClient,
		{ invalidatePages } as never,
	)

	return { service, repository, access, members, boards, invalidatePages }
}

describe('NotebooksService', () => {
	test('Перенос перепроверяет подключённых участников всех страниц', async () => {
		const { service, repository, invalidatePages } = createService()
		Object.assign(repository, { move: async () => ({ id: notebook.id }) })
		await service.move(notebook.id, notebook.ownerId, 'destination')
		expect(invalidatePages).toHaveBeenCalledWith(['page'])
	})
	test('Возвращает участнику области все её тетради', async () => {
		const { service, repository } = createService()

		await expect(service.getAll({ workspaceId: notebook.workspaceId }, 'user-1')).resolves.toHaveLength(1)
		expect(repository.findMany).toHaveBeenCalledWith({
			where: { workspaceId: notebook.workspaceId },
			take: undefined,
		})
	})

	test('Возвращает 404 для отсутствующей тетради', async () => {
		const { service, repository } = createService()
		repository.findById.mockResolvedValue(null)

		await expect(service.getOne('missing')).rejects.toBeInstanceOf(NotFoundException)
	})

	test('Открывает публичную тетрадь гостю', async () => {
		const { service, access } = createService()
		access.toNotebook.mockResolvedValue('VIEWER')

		await expect(service.getOne(notebook.id)).resolves.toMatchObject({ accessRole: 'VIEWER' })
	})

	test('Запрещает создание редактору области', async () => {
		const { service, boards, repository } = createService()
		boards.getWorkspaceAccess.mockResolvedValue('EDITOR')

		await expect(service.create({ name: 'Notebook', workspaceId: notebook.workspaceId }, 'user-1'))
			.rejects.toBeInstanceOf(ForbiddenException)
		expect(repository.create).not.toHaveBeenCalled()
	})

	test('Создаёт тетрадь администратору области', async () => {
		const { service, repository } = createService()

		await expect(service.create({ name: 'Notebook', workspaceId: notebook.workspaceId }, 'user-1'))
			.resolves.toMatchObject({ accessRole: 'OWNER' })
		expect(repository.create).toHaveBeenCalledWith({
			name: 'Notebook',
			workspaceId: notebook.workspaceId,
			accessLevel: undefined,
			ownerId: 'user-1',
			pages: { create: { title: '', position: 1, createdBy: 'user-1' } },
		})
	})

	test('Запрещает администратору передавать владение', async () => {
		const { service, access, repository } = createService()
		access.toNotebook.mockResolvedValue('ADMIN')

		await expect(service.update(notebook.id, { ownerId: 'user-2' }, 'admin-1'))
			.rejects.toBeInstanceOf(ForbiddenException)
		expect(repository.update).not.toHaveBeenCalled()
	})

	test('Разрешает удаление только владельцу', async () => {
		const { service, access, repository } = createService()
		access.toNotebook.mockResolvedValue('ADMIN')

		await expect(service.remove(notebook.id, 'admin-1')).rejects.toBeInstanceOf(ForbiddenException)
		expect(repository.remove).not.toHaveBeenCalled()

		access.toNotebook.mockResolvedValue('OWNER')
		await expect(service.remove(notebook.id, 'owner-1')).resolves.toMatchObject({ accessRole: 'OWNER' })
		expect(repository.remove).toHaveBeenCalledWith(notebook.id, 'owner-1')
	})
})
