import {
	Body,
	Controller,
	Delete,
	Get,
	Header,
	Param,
	Patch,
	Post,
} from '@nestjs/common'
import { ApiTags } from '@nestjs/swagger'

import { CurrentUserId, OptionalUserId } from '../currentUserId.decorator'

import {
	CreateNotebookPageDto,
	NotebookPageMutationDto,
	ReorderNotebookPagesDto,
	UpdateNotebookPageDto,
} from './notebook-page.dto'
import { PagesService } from './pages.service'

@ApiTags('notebook pages')
@Controller('api/notebooks/:notebookId/pages')
export class NotebookPagesController {
	constructor(private readonly pages: PagesService) {}

	@Get()
	list(@Param('notebookId') notebookId: string, @OptionalUserId() actorId?: string) {
		return this.pages.list(notebookId, actorId)
	}

	@Get('deleted')
	@Header('Cache-Control', 'private, no-store')
	deleted(@Param('notebookId') notebookId: string, @CurrentUserId() actorId: string) {
		return this.pages.deleted(notebookId, actorId)
	}

	@Post()
	create(
		@Param('notebookId') notebookId: string,
		@Body() body: CreateNotebookPageDto,
		@CurrentUserId() actorId: string,
	) {
		return this.pages.create(notebookId, body, actorId)
	}

	@Post('reorder')
	reorder(
		@Param('notebookId') notebookId: string,
		@Body() body: ReorderNotebookPagesDto,
		@CurrentUserId() actorId: string,
	) {
		return this.pages.reorder(notebookId, body, actorId)
	}
}

@ApiTags('notebook pages')
@Controller('api/notebook-pages')
export class PagesController {
	constructor(private readonly pages: PagesService) {}

	@Get(':id')
	getOne(@Param('id') id: string, @OptionalUserId() actorId?: string) {
		return this.pages.getOne(id, actorId)
	}

	@Patch(':id')
	rename(
		@Param('id') id: string,
		@Body() body: UpdateNotebookPageDto,
		@CurrentUserId() actorId: string,
	) {
		return this.pages.rename(id, body, actorId)
	}

	@Delete(':id')
	remove(
		@Param('id') id: string,
		@Body() body: NotebookPageMutationDto,
		@CurrentUserId() actorId: string,
	) {
		return this.pages.remove(id, body, actorId)
	}

	@Post(':id/restore')
	restore(
		@Param('id') id: string,
		@Body() body: NotebookPageMutationDto,
		@CurrentUserId() actorId: string,
	) {
		return this.pages.restore(id, body, actorId)
	}
}
