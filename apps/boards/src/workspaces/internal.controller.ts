import { Controller, Get, NotFoundException, Param, Query } from '@nestjs/common'
import { ApiExcludeController } from '@nestjs/swagger'

import { AccessService } from '../access/access.service'

import { WorkspaceRepository } from './workspace.repository'

@ApiExcludeController()
@Controller('internal/workspaces')
export class InternalWorkspacesController {
	constructor(
		private readonly workspaces: WorkspaceRepository,
		private readonly access: AccessService,
	) {}

	@Get('visible')
	async visible(@Query('userId') userId?: string) {
		const rows = await this.workspaces.findVisibleIds(this.access.visibleWorkspaces(userId))
		return rows.map(row => row.id)
	}

	@Get('participating')
	async participating(@Query('viewer') viewer: string, @Query('participant') participant: string) {
		if (!viewer || !participant) return []
		const rows = await this.workspaces.findVisibleIds(this.access.participatingTeams(viewer, participant))
		return rows.map(row => row.id)
	}

	@Get(':id/participants')
	async participants(@Param('id') id: string) {
		const workspace = await this.workspaces.findParticipants(id)
		if (!workspace) return []
		return [...new Set([workspace.ownerId, ...workspace.members.map(member => member.userId)])]
	}

	@Get(':id/access')
	async getAccess(@Param('id') id: string, @Query('userId') userId?: string) {
		const workspace = await this.workspaces.findPlainById(id)
		if (!workspace) throw new NotFoundException('Workspace not found')

		return { accessRole: await this.access.toWorkspace(workspace, userId) }
	}
}
