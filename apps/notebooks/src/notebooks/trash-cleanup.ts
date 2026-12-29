import { createHash } from 'node:crypto'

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

import { FileStorageService } from '../attachments/file-storage.service'
import { CollabClient } from '../clients/collab.client'
import { PrismaService } from '../prisma.service'

@Injectable()
export class NotebookTrashCleanup implements OnModuleInit, OnModuleDestroy {
	private stop?: () => Promise<void>

	constructor(
		private readonly db: PrismaService,
		private readonly collab: CollabClient,
		private readonly storage: FileStorageService,
	) {}

	onModuleInit() {
		this.stop = startTrashWorker(() => this.run())
	}

	onModuleDestroy() {
		return this.stop?.()
	}

	async run() {
		const client = this.db.client
		await purgeExpired(client, 'notebook')
		const pages = await claimDocuments(client, 'notebook')
		const files = await client.$queryRaw<{ key: string }[]>`
    WITH due AS (
      SELECT key FROM notebooks.file_cleanup WHERE available_at <= NOW()
      ORDER BY available_at LIMIT 10 FOR UPDATE SKIP LOCKED
    )
    UPDATE notebooks.file_cleanup f SET available_at = NOW() + INTERVAL '5 minutes'
    FROM due WHERE f.key = due.key RETURNING f.key
  `
		const results = await Promise.allSettled([
			...pages.map(async ({ id }) => {
				await this.collab.recheck(id)
				await client.pageCleanup.updateMany({
					where: { id },
					data: { availableAt: null },
				})
			}),
			...files.map(({ key }) => this.removeFile(key)),
		])
		if (results.some((result) => result.status === 'rejected'))
			throw new Error('Pending notebook cleanup')
	}

	private async removeFile(key: string) {
		const client = this.db.client
		const canDelete = await client.$transaction(async (tx) => {
			// Блокировку разделяет триггер создания вложений. Сеть не держит транзакцию.
			await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${key}, 0))`
			const linked = await tx.attachment.findFirst({
				where: { providerFileKey: key },
				select: { id: true },
			})
			if (linked) {
				await tx.fileCleanup.delete({ where: { key } })
				return false
			}
			await tx.fileCleanup.update({ where: { key }, data: { deleting: true } })
			return true
		})
		if (!canDelete) return
		await this.storage.deleteFile(key)
		// Запоздалое копирование не должно сохранить ссылку на удалённый файл.
		const digest = createHash('sha256').update(key).digest('hex')
		await client.fileCleanup.update({
			where: { key },
			data: { key: 'retired:' + digest, availableAt: null },
		})
	}
}
