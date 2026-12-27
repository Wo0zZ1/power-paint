import { Body, Controller, Get, HttpCode, NotFoundException, Param, Post, Query } from '@nestjs/common'
import { ApiExcludeController } from '@nestjs/swagger'
import { createZodDto } from 'nestjs-zod'
import { z } from 'zod'

import { AccessService } from '../access/access.service'

import { BoardRepository } from './board.repository'

class NameOrderDto extends createZodDto(z.object({
	entries: z.array(z.object({ id: z.string().min(1), name: z.string() })).min(2).max(200),
})) {}

// Внутренний эндпоинт для collab: на апгрейде до WebSocket он спрашивает,
// что этому пользователю можно на этом холсте. Инвариант доступа остаётся
// здесь, а не расползается по шлюзу и realtime-сервису.
@ApiExcludeController()
@Controller('internal/boards')
export class InternalBoardsController {
	constructor(
		private readonly boards: BoardRepository,
		private readonly access: AccessService,
	) {}

	@Get(':id/exists')
	async exists(@Param('id') id: string) {
		return { id, exists: Boolean(await this.boards.findStored(id)) }
	}

	@Get(':id/access')
	async getAccess(@Param('id') id: string, @Query('userId') userId?: string) {
		const board = await this.boards.findById(id)
		if (!board) throw new NotFoundException('Board not found')

		return { accessRole: await this.access.toBoard(board, userId) }
	}

	@Post('name-order')
	@HttpCode(200)
	nameOrder(@Body() { entries }: NameOrderDto) {
		return this.boards.nameOrder(entries)
	}
}
