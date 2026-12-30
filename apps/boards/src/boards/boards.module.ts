import { Module } from '@nestjs/common'

import { AccessService } from '../access/access.service'
import { CollabClient } from '../clients/collab.client'
import { EventsModule } from '../events/events.module'
import { UsersClient } from '../clients/users.client'
import { MembersService } from '../members.service'
import { PrismaService } from '../prisma.service'

import { BoardRepository } from './board.repository'
import { BoardsController } from './boards.controller'
import { InternalBoardsController } from './internal.controller'
import { BoardsService } from './boards.service'
import { PreviewController } from './preview.controller'
import { PreviewService } from './preview.service'
import { BoardTrashCleanup } from './trash-cleanup'

@Module({
	imports: [EventsModule],
	controllers: [BoardsController, InternalBoardsController, PreviewController],
	providers: [
		PrismaService,
		AccessService,
		CollabClient,
		UsersClient,
		MembersService,
		BoardRepository,
		BoardTrashCleanup,
		BoardsService,
		PreviewService,
	],
})
export class BoardsModule {}
