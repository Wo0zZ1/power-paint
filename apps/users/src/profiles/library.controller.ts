import { Body, Controller, Get, Header, HttpCode, Post } from '@nestjs/common'
import { createZodDto } from 'nestjs-zod'
import { z } from 'zod'

import { CurrentUserId } from '../currentUserId.decorator'
import { PrismaService } from '../prisma.service'

export class LibraryEntryDto extends createZodDto(z.strictObject({
	kind: z.enum(['board', 'notebook']),
	resourceId: z.uuid(),
	action: z.enum(['save', 'remove', 'pin', 'unpin', 'open']),
})) {}

const select = { kind: true, resourceId: true, pinned: true, openedAt: true } as const

@Controller('api/users/me/library')
export class LibraryController {
	constructor(private readonly db: PrismaService) {}

	@Get('favorites')
	@Header('Cache-Control', 'private, no-store')
	favorites(@CurrentUserId() userId: string) {
		return this.db.client.libraryEntry.findMany({
			where: { userId, favorite: true },
			orderBy: [{ pinned: 'desc' }, { savedAt: 'desc' }, { kind: 'asc' }, { resourceId: 'asc' }],
			select,
		})
	}

	@Get('history')
	@Header('Cache-Control', 'private, no-store')
	history(@CurrentUserId() userId: string) {
		return this.db.client.libraryEntry.findMany({
			where: { userId, openedAt: { not: null } },
			orderBy: [{ openedAt: 'desc' }, { kind: 'asc' }, { resourceId: 'asc' }],
			take: 50,
			select,
		})
	}

	@Post()
	@HttpCode(204)
	async save(@CurrentUserId() userId: string, @Body() data: LibraryEntryDto) {
		const { kind, resourceId, action } = data
		const key = { userId, kind, resourceId }
		const update = action === 'open'
			? { openedAt: new Date() }
			: {
				favorite: action !== 'remove',
				...(action !== 'save' && { pinned: action === 'pin' }),
				savedAt: action === 'remove' ? null : new Date(),
			}
		await this.db.client.libraryEntry.upsert({
			where: { userId_kind_resourceId: key },
			create: { ...key, ...update },
			update,
		})
	}
}
