import {
	createParamDecorator,
	ExecutionContext,
	UnauthorizedException,
} from '@nestjs/common'
import type { Request } from 'express'

const readUserId = (context: ExecutionContext) =>
	context.switchToHttp().getRequest<Request>().header('x-user-id')

export const CurrentUserId = createParamDecorator(
	(_: unknown, context: ExecutionContext): string => {
		const userId = readUserId(context)
		if (!userId) throw new UnauthorizedException()
		return userId
	},
)

export const OptionalUserId = createParamDecorator(
	(_: unknown, context: ExecutionContext): string | undefined =>
		readUserId(context),
)
