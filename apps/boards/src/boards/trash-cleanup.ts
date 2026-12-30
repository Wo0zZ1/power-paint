import {
	Injectable,
	type OnModuleDestroy,
	type OnModuleInit,
} from '@nestjs/common'
import {
	claimDocuments,
	purgeExpired,
	startTrashWorker,
} from '@power-paint/db/client'

import { CONFIG } from '../config'
import { PrismaService } from '../prisma.service'
import { activityCutoff } from '../workspaces/workspace.repository'

@Injectable()
export class BoardTrashCleanup implements OnModuleInit, OnModuleDestroy {
	private stop?: () => Promise<void>
	constructor(private readonly db: PrismaService) {}

	onModuleInit() {
		this.stop = startTrashWorker(() => this.run())
	}

	onModuleDestroy() {
		return this.stop?.()
	}

	async run() {
		const client = this.db.client
		await purgeExpired(client, 'board')
		await client.workspaceActivity.deleteMany({
			where: { createdAt: { lt: activityCutoff() } },
			limit: 500,
		})
		const jobs = await claimDocuments(client, 'board')
		if (!jobs.length) return
		const token = CONFIG.COLLAB_INTERNAL_TOKEN
		if (!token) throw new Error('Missing collaboration token')
		const results = await Promise.allSettled(
			jobs.map(async ({ id }) => {
				const url = new URL(
					'/internal/documents/' + encodeURIComponent(id) + '/recheck',
					CONFIG.COLLAB_SERVICE_URL,
				)
				const response = await fetch(url, {
					method: 'POST',
					headers: { authorization: 'Bearer ' + token },
					signal: AbortSignal.timeout(3000),
					redirect: 'error',
				})
				if (response.status !== 204)
					throw new Error('Document verification unavailable')
				await client.boardCleanup.deleteMany({ where: { id } })
			}),
		)
		if (results.some((result) => result.status === 'rejected'))
			throw new Error('Pending board cleanup')
	}
}
