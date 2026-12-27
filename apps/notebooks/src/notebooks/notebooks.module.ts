import { Module } from '@nestjs/common'

import { AccessService } from '../access/access.service'
import { CollabClient } from '../clients/collab.client'
import { BoardsClient } from '../clients/boards.client'
import { UsersClient } from '../clients/users.client'
import { MembersService } from '../members.service'
import { PrismaService } from '../prisma.service'

import { NotebookRepository } from './notebook.repository'
import { NotebooksController } from './notebooks.controller'
import { NotebooksService } from './notebooks.service'

@Module({
	controllers: [NotebooksController],
	providers: [
		PrismaService,
		AccessService,
		BoardsClient,
		CollabClient,
		UsersClient,
		MembersService,
		NotebookRepository,
		NotebooksService,
	],
	exports: [UsersClient, PrismaService, NotebooksService, AccessService, BoardsClient],
})
export class NotebooksModule {}
