import {
	Controller,
	Get,
	NotFoundException,
	Param,
	ParseUUIDPipe,
	ServiceUnavailableException,
} from '@nestjs/common'
import { ApiExcludeController } from '@nestjs/swagger'

import { UsersClient } from '../clients/users.client'
import { PrismaService } from '../prisma.service'

@ApiExcludeController()
@Controller('internal/mail-recipients')
export class MailRecipientController {
	constructor(
		private readonly db: PrismaService,
		private readonly users: UsersClient,
	) {}
	@Get(':id')
	async get(@Param('id', ParseUUIDPipe) id: string) {
		const account = await this.db.client.user.findFirst({
			where: { id, emailVerified: { not: null } },
			select: { email: true },
		})
		if (!account) throw new NotFoundException()
		const profile = await this.users.getProfile(id, AbortSignal.timeout(3000))
		if (!profile || profile.userId !== id)
			throw new ServiceUnavailableException()
		return { email: account.email, locale: profile.locale }
	}
}
