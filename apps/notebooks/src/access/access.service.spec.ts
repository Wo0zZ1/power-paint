import type { AccessRole } from '@power-paint/contracts'

import type { PrismaService } from '../prisma.service'
import type { BoardsClient } from '../clients/boards.client'

import { AccessService, combineAccessRoles } from './access.service'

describe('Notebook access', () => {
	test.each([
		['OWNER', 'NONE', 'OWNER'],
		['ADMIN', 'EDITOR', 'ADMIN'],
		['EDITOR', 'ADMIN', 'ADMIN'],
		['VIEWER', 'NONE', 'VIEWER'],
		['NONE', 'VIEWER', 'VIEWER'],
		['NONE', 'NONE', 'NONE'],
	])(
		'Выбирает наиболее сильную роль: %s и %s',
		(workspaceRole, notebookRole, expected) => {
			expect(
				combineAccessRoles(
					workspaceRole as AccessRole,
					notebookRole as AccessRole,
				),
			).toBe(expected)
		},
	)

	const notebook = {
		id: 'notebook-1',
		workspaceId: 'workspace-1',
		ownerId: 'owner-1',
		accessLevel: 'private' as const,
	}

	const createAccess = ({
		workspaceRole = 'NONE',
		memberRole = null,
	}: {
		workspaceRole?: AccessRole
		memberRole?: 'viewer' | 'editor' | 'admin' | null
	}) => {
		const getWorkspaceAccess = jest.fn().mockResolvedValue(workspaceRole)
		const findUnique = jest.fn().mockResolvedValue(memberRole ? { role: memberRole } : null)
		const access = new AccessService(
			{ getWorkspaceAccess } as unknown as BoardsClient,
			{
				client: { notebookMember: { findUnique } },
			} as unknown as PrismaService,
		)

		return { access, getWorkspaceAccess, findUnique }
	}

	test('Владелец тетради получает OWNER без обращения к boards', async () => {
		const { access, getWorkspaceAccess } = createAccess({})

		await expect(access.toNotebook(notebook, 'owner-1')).resolves.toBe('OWNER')
		expect(getWorkspaceAccess).not.toHaveBeenCalled()
	})

	test.each([
		['public_view', 'VIEWER'],
		['public_edit', 'EDITOR'],
	] as const)('Гость получает роль публичной тетради %s', async (accessLevel, expected) => {
		const { access, findUnique } = createAccess({})

		await expect(access.toNotebook({ ...notebook, accessLevel })).resolves.toBe(expected)
		expect(findUnique).not.toHaveBeenCalled()
	})

	test('Приватная тетрадь без членства недоступна', async () => {
		const { access } = createAccess({ workspaceRole: 'NONE' })

		await expect(access.toNotebook(notebook, 'user-1')).resolves.toBe('NONE')
	})

	test('Прямое членство усиливает роль области', async () => {
		const { access } = createAccess({ workspaceRole: 'EDITOR', memberRole: 'admin' })

		await expect(access.toNotebook(notebook, 'user-1')).resolves.toBe('ADMIN')
	})
})
