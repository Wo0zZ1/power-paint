import { Body, Controller, Get, HttpCode, Param, Post } from '@nestjs/common'
import { ApiTags } from '@nestjs/swagger'
import { createNamedPageVersionSchema, restorePageVersionSchema } from '@power-paint/contracts'
import { createZodDto } from 'nestjs-zod'

import { CurrentUserId, OptionalUserId } from '../currentUserId.decorator'

import { VersionsService } from './versions.service'

class CreateNamedPageVersionDto extends createZodDto(createNamedPageVersionSchema) {}
class RestorePageVersionDto extends createZodDto(restorePageVersionSchema) {}

@ApiTags('notebook page versions')
@Controller('api/notebook-pages/:id/versions')
export class VersionsController {
	constructor(private readonly versions: VersionsService) {}

	@Get()
	list(@Param('id') pageId: string, @OptionalUserId() userId?: string) {
		return this.versions.list(pageId, userId)
	}

	@Post()
	create(
		@Param('id') pageId: string,
		@Body() body: CreateNamedPageVersionDto,
		@CurrentUserId() userId: string,
	) {
		return this.versions.create(pageId, body, userId)
	}

	@Get(':versionId')
	preview(
		@Param('id') pageId: string,
		@Param('versionId') versionId: string,
		@OptionalUserId() userId?: string,
	) {
		return this.versions.preview(pageId, versionId, userId)
	}

	@Post(':versionId/restore')
	@HttpCode(200)
	restore(
		@Param('id') pageId: string,
		@Param('versionId') versionId: string,
		@Body() body: RestorePageVersionDto,
		@CurrentUserId() userId: string,
	) {
		return this.versions.restore(pageId, versionId, body, userId)
	}
}
