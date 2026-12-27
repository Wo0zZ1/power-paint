import { timingSafeEqual } from 'node:crypto'

import { Body, Controller, Get, Headers, HttpCode, Param, ParseUUIDPipe, Post, Query, UnauthorizedException } from '@nestjs/common'
import { ApiExcludeController } from '@nestjs/swagger'
import { createZodDto } from 'nestjs-zod'
import { z } from 'zod'

import { CONFIG } from '../config'
import { AutomaticVersionsService } from '../versions/automatic-versions.service'

import { PagesService } from './pages.service'

class PageChangeDto extends createZodDto(z.object({ userId: z.string().min(1).optional() })) {}

class ChangeEventDto extends createZodDto(z.strictObject({
	sequence: z.string().refine(value => /^[1-9]\d{0,18}$/.test(value) && BigInt(value) <= BigInt('9223372036854775807')),
	persistedAt: z.iso.datetime(),
	userId: z.string().min(1).optional(),
})) {}

@ApiExcludeController()
@Controller('internal/notebook-pages')
export class InternalNotebookPagesController {
	constructor(
		private readonly pages: PagesService,
		private readonly automaticVersions: AutomaticVersionsService,
	) {}

	@Get(':id/exists')
	async exists(@Param('id', ParseUUIDPipe) id: string) {
		return { id, exists: await this.pages.exists(id) }
	}

	@Get(':id/access')
	getAccess(@Param('id') id: string, @Query('userId') userId?: string) {
		return this.pages.getAccess(id, userId).then(accessRole => ({ accessRole }))
	}

	@Post(':id/change')
	@HttpCode(204)
	change(@Param('id', ParseUUIDPipe) id: string, @Body() body: PageChangeDto) {
		return this.automaticVersions.changed(id, body.userId)
	}

	@Post(':id/change-events')
	@HttpCode(204)
	acceptEvent(
		@Param('id', ParseUUIDPipe) id: string,
		@Headers('authorization') authorization: string | undefined,
		@Body() body: ChangeEventDto,
	) {
		const token = CONFIG.COLLAB_INTERNAL_TOKEN
		const expected = Buffer.from(`Bearer ${token}`)
		const actual = Buffer.from(authorization ?? '')
		if (!token || actual.length !== expected.length || !timingSafeEqual(actual, expected)) {
			throw new UnauthorizedException()
		}
		return this.automaticVersions.changed(id, body.userId, BigInt(body.sequence), new Date(body.persistedAt))
	}
}
