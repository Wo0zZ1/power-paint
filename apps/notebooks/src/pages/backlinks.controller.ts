import { Controller, Get, Header, NotFoundException, Param, ParseUUIDPipe } from '@nestjs/common'
import { AccessRole } from '@power-paint/contracts'

import { AccessService } from '../access/access.service'
import { BoardsClient } from '../clients/boards.client'
import { CollabClient } from '../clients/collab.client'
import { OptionalUserId } from '../currentUserId.decorator'
import { PrismaService } from '../prisma.service'

import { PagesService } from './pages.service'

@Controller('api/notebooks/backlinks')
export class BacklinksController {
	constructor(
		private readonly prisma: PrismaService,
		private readonly access: AccessService,
		private readonly boards: BoardsClient,
		private readonly collab: CollabClient,
		private readonly pages: PagesService,
	) {}

	@Get('board/:id')
	@Header('Cache-Control', 'private, no-store')
	async board(@Param('id', ParseUUIDPipe) id: string, @OptionalUserId() actor?: string) {
		const role = await this.boards.getBoardAccess(id, actor)
		if (!(AccessRole[role] >= AccessRole.VIEWER)) throw new NotFoundException()
		return this.sources([`/boards/${id}`], actor)
	}

	@Get('page/:id')
	@Header('Cache-Control', 'private, no-store')
	async page(@Param('id', ParseUUIDPipe) id: string, @OptionalUserId() actor?: string) {
		const { page } = await this.pages.getOne(id, actor)
		const notebook = `/notebooks/${page.notebookId}`
		return this.sources([notebook, `${notebook}?page=${id}`], actor, id)
	}

	private async sources(targets: string[], actor?: string, current?: string) {
		const ids = await this.collab.backlinks(targets)
		if (!ids.length) return []
		const workspaces = await this.boards.visibleWorkspaceIds(actor)
		const visible = this.access.visibleNotebooks(actor)
		return this.prisma.client.notebookPage.findMany({
			where: {
				id: { in: ids, not: current },
				deletedAt: null,
				notebook: { trash: null, OR: [visible, { workspaceId: { in: workspaces } }] },
			},
			select: { id: true, title: true, notebookId: true, notebook: { select: { name: true } } },
			orderBy: [{ notebook: { name: 'asc' } }, { position: 'asc' }, { id: 'asc' }],
		})
	}
}
