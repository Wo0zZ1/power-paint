import { Injectable } from '@nestjs/common'
import { AccessRole } from '@power-paint/contracts'
import type { AccessRole as AccessRoleType } from '@power-paint/contracts'
import { NotebookAccessLevel, NotebookMemberRole } from '@power-paint/db'
import type { Notebook, Prisma } from '@power-paint/db'

import { BoardsClient } from '../clients/boards.client'
import { PrismaService } from '../prisma.service'

export const combineAccessRoles = (
	...roles: AccessRoleType[]
): AccessRoleType =>
	roles.reduce<AccessRoleType>(
		(strongest, role) =>
			AccessRole[role] > AccessRole[strongest] ? role : strongest,
		'NONE',
	)

const roleByMembership: Record<NotebookMemberRole, AccessRoleType> = {
	[NotebookMemberRole.admin]: 'ADMIN',
	[NotebookMemberRole.editor]: 'EDITOR',
	[NotebookMemberRole.viewer]: 'VIEWER',
}

const roleByAccessLevel: Record<NotebookAccessLevel, AccessRoleType> = {
	[NotebookAccessLevel.public_edit]: 'EDITOR',
	[NotebookAccessLevel.public_view]: 'VIEWER',
	[NotebookAccessLevel.private]: 'NONE',
}

type NotebookIdentity = Pick<
	Notebook,
	'id' | 'workspaceId' | 'ownerId' | 'accessLevel'
>

@Injectable()
export class AccessService {
	constructor(
		private readonly boards: BoardsClient,
		private readonly prisma: PrismaService,
	) {}

	async toNotebook(
		notebook: NotebookIdentity,
		userId?: string,
	): Promise<AccessRoleType> {
		if (userId && userId === notebook.ownerId) return 'OWNER'

		const [workspaceRole, membership] = await Promise.all([
			this.boards.getWorkspaceAccess(notebook.workspaceId, userId),
			userId
				? this.prisma.client.notebookMember.findUnique({
						where: {
							notebookId_userId: { notebookId: notebook.id, userId },
						},
					})
				: null,
		])

		return combineAccessRoles(
			workspaceRole,
			membership ? roleByMembership[membership.role] : 'NONE',
			roleByAccessLevel[notebook.accessLevel],
		)
	}

	visibleNotebooks(userId?: string): Prisma.NotebookWhereInput {
		const isPublic = { accessLevel: { not: NotebookAccessLevel.private } }
		if (!userId) return isPublic

		return {
			OR: [
				{ ownerId: userId },
				{ members: { some: { userId } } },
				isPublic,
			],
		}
	}
}
