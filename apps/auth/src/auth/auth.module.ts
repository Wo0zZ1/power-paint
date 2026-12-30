import { Module } from '@nestjs/common'

import { UsersClient } from '../clients/users.client'
import { PrismaService } from '../prisma.service'
import { SessionModule } from '../session/session.module'

import { AccountRepository } from './account.repository'
import { AuthController } from './auth.controller'
import { AuthService } from './auth.service'
import { MailRecipientController } from './mail-recipient.controller'

@Module({
	imports: [SessionModule],
	controllers: [AuthController, MailRecipientController],
	providers: [PrismaService, UsersClient, AccountRepository, AuthService],
})
export class AuthModule {}
