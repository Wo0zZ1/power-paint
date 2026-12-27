import { NotFoundException } from '@nestjs/common'

import type { AccessService } from '../access/access.service'

import { InternalWorkspacesController } from './internal.controller'
import type { WorkspaceRepository } from './workspace.repository'

describe('InternalWorkspacesController', () => {
	const workspace = { id: 'workspace-1' }

	test('Для уведомлений возвращает только владельца и участников без дублей', async () => {
		const repository = { findParticipants: async () => ({
			ownerId: 'owner', members: [{ userId: 'owner' }, { userId: 'member' }],
		}) }
		const controller = new InternalWorkspacesController(repository as never, {} as never)
		expect(await controller.participants(workspace.id)).toEqual(['owner', 'member'])
	})

	test('Возвращает роль пользователя в рабочей области', async () => {
		const repository = { findPlainById: jest.fn().mockResolvedValue(workspace) }
		const access = { toWorkspace: jest.fn().mockResolvedValue('EDITOR') }
		const controller = new InternalWorkspacesController(
			repository as unknown as WorkspaceRepository,
			access as unknown as AccessService,
		)

		await expect(controller.getAccess(workspace.id, 'user-1')).resolves.toEqual({ accessRole: 'EDITOR' })
		expect(access.toWorkspace).toHaveBeenCalledWith(workspace, 'user-1')
	})

	test('Возвращает 404 для отсутствующей области', async () => {
		const repository = { findPlainById: jest.fn().mockResolvedValue(null) }
		const controller = new InternalWorkspacesController(
			repository as unknown as WorkspaceRepository,
			{ toWorkspace: jest.fn() } as unknown as AccessService,
		)

		await expect(controller.getAccess('missing')).rejects.toBeInstanceOf(NotFoundException)
	})
})
