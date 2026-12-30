import { BadRequestException, Body, Controller, Get, Header, HttpCode, Post, Query } from '@nestjs/common'
import { decodeSearchCursor, encodeSearchCursor } from '@power-paint/contracts'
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
const HISTORY_PAGE_SIZE = 50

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
	async history(@CurrentUserId() userId: string, @Query('cursor') cursor?: string) {
		let after: { openedAt: Date; kind: 'board' | 'notebook'; resourceId: string } | undefined
		if (cursor !== undefined) {
			const decoded = decodeSearchCursor(cursor, 'updated')
			if (!decoded) throw new BadRequestException('Invalid history cursor')
			const separator = decoded.id.indexOf(':')
			const kind = decoded.id.slice(0, separator)
			const resourceId = decoded.id.slice(separator + 1)
			if ((kind !== 'board' && kind !== 'notebook') || !z.uuid().safeParse(resourceId).success)
				throw new BadRequestException('Invalid history cursor')
			after = { openedAt: new Date(decoded.value), kind, resourceId }
		}
		const rows = await this.db.client.libraryEntry.findMany({
			where: {
				userId,
				openedAt: { not: null },
				...(after && {
					OR: [
						{ openedAt: { lt: after.openedAt } },
						{ openedAt: after.openedAt, OR: [
							{ kind: { gt: after.kind } },
							{ kind: after.kind, resourceId: { gt: after.resourceId } },
						] },
					],
				}),
			},
			orderBy: [{ openedAt: 'desc' }, { kind: 'asc' }, { resourceId: 'asc' }],
			take: HISTORY_PAGE_SIZE + 1,
			select,
		})
		const items = rows.slice(0, HISTORY_PAGE_SIZE)
		const last = items.at(-1)
		return {
			items,
			nextCursor: rows.length > HISTORY_PAGE_SIZE && last?.openedAt
				? encodeSearchCursor({
					sort: 'updated', value: last.openedAt.toISOString(),
					id: `${last.kind}:${last.resourceId}`,
				})
				: null,
		}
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
