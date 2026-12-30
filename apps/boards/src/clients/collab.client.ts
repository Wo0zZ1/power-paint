import {
	ConflictException,
	ForbiddenException,
	Injectable,
	ServiceUnavailableException,
} from '@nestjs/common'
import { z } from 'zod'

import { CONFIG } from '../config'

const COMMENT_TIMEOUT_MS = 5000
const contextSchema = z.object({
	text: z.string().min(1).max(2000),
	participantIds: z.array(z.guid()),
})

@Injectable()
export class CollabClient {
	async getCommentContext(
		boardId: string,
		{
			threadId,
			messageId,
		}: {
			threadId: string
			messageId: string
		},
		actor: string,
	) {
		const token = CONFIG.COLLAB_INTERNAL_TOKEN
		if (!token) throw this.unavailable()

		const url = new URL(
			`/internal/documents/${encodeURIComponent(boardId)}/comment`,
			CONFIG.COLLAB_SERVICE_URL,
		)
		const response = await fetch(url, {
			method: 'POST',
			headers: {
				authorization: `Bearer ${token}`,
				'x-thread-id': threadId,
				'x-message-id': messageId,
				'x-user-id': actor,
			},
			signal: AbortSignal.timeout(COMMENT_TIMEOUT_MS),
		}).catch(() => null)

		if (response?.status === 409)
			throw new ConflictException('Comment not synced')
		if (response?.status === 403) throw new ForbiddenException()
		if (!response?.ok) throw this.unavailable()

		const context = contextSchema.safeParse(
			await response.json().catch(() => null),
		)
		if (!context.success) throw this.unavailable()
		return context.data
	}

	private unavailable() {
		return new ServiceUnavailableException('Failed to read comment context')
	}
}
