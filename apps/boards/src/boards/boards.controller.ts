import {
	Body,
	Controller,
	Delete,
	Get,
	Header,
	HttpCode,
	Param,
	ParseUUIDPipe,
	Patch,
	Post,
	Query,
} from '@nestjs/common'
import { ApiOperation, ApiTags } from '@nestjs/swagger'
import { notificationLookupSchema } from '@power-paint/contracts'
import { createZodDto } from 'nestjs-zod'
import type { BoardsSearchResponse } from '@power-paint/contracts'

import { CurrentUserId, OptionalUserId } from '../currentUserId.decorator'

import {
	BoardsQueryDto,
	BoardsSearchQueryDto,
	CommentNotificationDto,
	CreateBoardDto,
	UpdateBoardDto,
} from './board.dto'
import { BoardsService } from './boards.service'

class NotificationLookupDto extends createZodDto(notificationLookupSchema) {}

@ApiTags('boards')
@Controller('api/boards')
export class BoardsController {
	constructor(private readonly boards: BoardsService) {}

	@Post(':id/duplicate')
	duplicate(
		@Param('id', ParseUUIDPipe) id: string,
		@Body() body: CreateBoardDto,
		@CurrentUserId() actorId: string,
	) {
		return this.boards.duplicate(id, body, actorId)
	}

	@Get()
	@ApiOperation({ summary: 'Доски, доступные пользователю' })
	getAll(
		@OptionalUserId() actorId: string | undefined,
		@Query() query: BoardsQueryDto,
	) {
		return this.boards.getAll(query, actorId)
	}

	@Get('notifications')
	@Header('Cache-Control', 'private, no-store')
	notifications(
		@CurrentUserId() actor: string,
		@Query() lookup: NotificationLookupDto,
	) {
		return this.boards.notifications(actor, lookup.ids)
	}

	@Post(':id/comments/notify')
	@HttpCode(204)
	notifyComment(
		@Param('id', ParseUUIDPipe) boardId: string,
		@Body() data: CommentNotificationDto,
		@CurrentUserId() actor: string,
	) {
		return this.boards.notifyComment(boardId, data, actor)
	}

	@Post('notifications/:id/read')
	readNotice(@Param('id', ParseUUIDPipe) id: string, @CurrentUserId() actor: string) {
		return this.boards.readNotice(actor, id)
	}

	@Get('trash')
	@Header('Cache-Control', 'private, no-store')
	trash(@CurrentUserId() actor: string) {
		return this.boards.trashed(actor)
	}

	@Post(':id/restore')
	restore(@Param('id', ParseUUIDPipe) id: string, @CurrentUserId() actor: string) {
		return this.boards.restore(id, actor)
	}

	@Post(':id/move')
	move(@Param('id', ParseUUIDPipe) id: string, @CurrentUserId() actor: string,
		@Body('workspaceId', ParseUUIDPipe) workspaceId: string) {
		return this.boards.move(id, actor, workspaceId)
	}

	@Get('invitations')
	@Header('Cache-Control', 'private, no-store')
	invitations(@CurrentUserId() actor: string) {
		return this.boards.invitations(actor)
	}

	@Post(':id/invitations')
	invite(@Param('id', ParseUUIDPipe) id: string, @CurrentUserId() actor: string,
		@Body('recipientId', ParseUUIDPipe) recipientId: string) {
		return this.boards.invite(id, actor, recipientId)
	}

	@Post('invitations/:id/accept')
	accept(@Param('id', ParseUUIDPipe) id: string, @CurrentUserId() actor: string) {
		return this.boards.accept(id, actor)
	}

	@Delete('invitations/:id')
	dismiss(@Param('id', ParseUUIDPipe) id: string, @CurrentUserId() actor: string) {
		return this.boards.dismiss(id, actor)
	}

	@Get('search')
	@ApiOperation({ summary: 'Поиск по доступным доскам' })
	search(
		@OptionalUserId() actorId: string | undefined,
		@Query() query: BoardsSearchQueryDto,
	): Promise<BoardsSearchResponse> {
		return this.boards.search(query, actorId)
	}

	@Get(':id/meta')
	@ApiOperation({ summary: 'Название доски для метаданных страницы' })
	@Header('Cache-Control', 'private, no-store')
	getMeta(@Param('id') id: string, @OptionalUserId() actor?: string) {
		return this.boards.getMeta(id, actor)
	}

	@Get(':id')
	@ApiOperation({ summary: 'Доска с ролью текущего пользователя' })
	getOne(@Param('id') id: string, @OptionalUserId() actorId?: string) {
		return this.boards.getOne(id, actorId)
	}

	@Post()
	@ApiOperation({ summary: 'Создание доски, требует роль ADMIN в области' })
	create(@Body() body: CreateBoardDto, @CurrentUserId() actorId: string) {
		return this.boards.create(body, actorId)
	}

	@Patch(':id')
	@ApiOperation({ summary: 'Изменение доски, требует роль ADMIN' })
	update(
		@Param('id') id: string,
		@Body() body: UpdateBoardDto,
		@CurrentUserId() actorId: string,
	) {
		return this.boards.update(id, body, actorId)
	}

	@Delete(':id')
	@ApiOperation({ summary: 'Удаление доски, требует роль OWNER' })
	remove(@Param('id') id: string, @CurrentUserId() actorId: string) {
		return this.boards.remove(id, actorId)
	}
}
