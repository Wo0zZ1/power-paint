import {
	Body,
	Controller,
	Delete,
	Get,
	Header,
	ParseUUIDPipe,
	Param,
	Patch,
	Post,
	Query,
} from '@nestjs/common'
import { ApiOperation, ApiTags } from '@nestjs/swagger'
import { notificationLookupSchema } from '@power-paint/contracts'
import { createZodDto } from 'nestjs-zod'
import type { NotebooksSearchResponse } from '@power-paint/contracts'

import { CurrentUserId, OptionalUserId } from '../currentUserId.decorator'

import {
	CreateNotebookDto,
	NotebooksQueryDto,
	NotebooksSearchQueryDto,
	UpdateNotebookDto,
} from './notebook.dto'
import { NotebooksService } from './notebooks.service'

class NotificationLookupDto extends createZodDto(notificationLookupSchema) {}

@ApiTags('notebooks')
@Controller('api/notebooks')
export class NotebooksController {
	constructor(private readonly notebooks: NotebooksService) {}

	@Get()
	@ApiOperation({ summary: 'Тетради, доступные пользователю' })
	getAll(@OptionalUserId() actorId: string | undefined, @Query() query: NotebooksQueryDto) {
		return this.notebooks.getAll(query, actorId)
	}

	@Get('notifications')
	@Header('Cache-Control', 'private, no-store')
	notifications(
		@CurrentUserId() actor: string,
		@Query() lookup: NotificationLookupDto,
	) {
		return this.notebooks.notifications(actor, lookup.ids)
	}

	@Post('notifications/:id/read')
	readNotice(@Param('id', ParseUUIDPipe) id: string, @CurrentUserId() actor: string) {
		return this.notebooks.readNotice(actor, id)
	}

	@Get('trash')
	@Header('Cache-Control', 'private, no-store')
	trash(@CurrentUserId() actor: string) {
		return this.notebooks.trashed(actor)
	}

	@Post(':id/restore')
	restore(@Param('id', ParseUUIDPipe) id: string, @CurrentUserId() actor: string) {
		return this.notebooks.restore(id, actor)
	}

	@Post(':id/move')
	move(@Param('id', ParseUUIDPipe) id: string, @CurrentUserId() actor: string,
		@Body('workspaceId', ParseUUIDPipe) workspaceId: string) {
		return this.notebooks.move(id, actor, workspaceId)
	}

	@Get('invitations')
	@Header('Cache-Control', 'private, no-store')
	invitations(@CurrentUserId() actor: string) {
		return this.notebooks.invitations(actor)
	}

	@Post(':id/invitations')
	invite(@Param('id', ParseUUIDPipe) id: string, @CurrentUserId() actor: string,
		@Body('recipientId', ParseUUIDPipe) recipientId: string) {
		return this.notebooks.invite(id, actor, recipientId)
	}

	@Post('invitations/:id/accept')
	accept(@Param('id', ParseUUIDPipe) id: string, @CurrentUserId() actor: string) {
		return this.notebooks.accept(id, actor)
	}

	@Delete('invitations/:id')
	dismiss(@Param('id', ParseUUIDPipe) id: string, @CurrentUserId() actor: string) {
		return this.notebooks.dismiss(id, actor)
	}

	@Get('search')
	@ApiOperation({ summary: 'Поиск по доступным тетрадям' })
	search(
		@OptionalUserId() actorId: string | undefined,
		@Query() query: NotebooksSearchQueryDto,
	): Promise<NotebooksSearchResponse> {
		return this.notebooks.search(query, actorId)
	}

	@Get(':id')
	@ApiOperation({ summary: 'Тетрадь с ролью текущего пользователя' })
	getOne(@Param('id') id: string, @OptionalUserId() actorId?: string) {
		return this.notebooks.getOne(id, actorId)
	}

	@Post()
	@ApiOperation({ summary: 'Создание тетради, требует роль ADMIN в области' })
	create(@Body() body: CreateNotebookDto, @CurrentUserId() actorId: string) {
		return this.notebooks.create(body, actorId)
	}

	@Patch(':id')
	@ApiOperation({ summary: 'Изменение тетради, требует роль ADMIN' })
	update(
		@Param('id') id: string,
		@Body() body: UpdateNotebookDto,
		@CurrentUserId() actorId: string,
	) {
		return this.notebooks.update(id, body, actorId)
	}

	@Delete(':id')
	@ApiOperation({ summary: 'Удаление тетради, требует роль OWNER' })
	remove(@Param('id') id: string, @CurrentUserId() actorId: string) {
		return this.notebooks.remove(id, actorId)
	}
}
