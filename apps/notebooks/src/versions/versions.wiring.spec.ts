jest.mock('@power-paint/db/client', () => ({
	...jest.requireActual<typeof import('@power-paint/db/client')>('@power-paint/db/client'),
	createPrismaClient: () => ({
		$connect: jest.fn(),
		$disconnect: jest.fn(),
		$executeRaw: jest.fn().mockResolvedValue(0),
		$queryRaw: jest.fn().mockResolvedValue([]),
		pageVersion: { deleteMany: jest.fn() },
	}),
}))

import type { AddressInfo } from 'node:net'

import { NestFactory } from '@nestjs/core'

import { AppModule } from '../app.module'
import { CONFIG } from '../config'

import { AutomaticVersionsService } from './automatic-versions.service'

test('HTTP уведомление из collab доходит до планировщика в основном модуле Nest', async () => {
	const changed = jest.spyOn(AutomaticVersionsService.prototype, 'changed').mockResolvedValue(undefined)
	const app = await NestFactory.create(AppModule, { logger: false, abortOnError: false })
	try {
		await app.listen(0, '127.0.0.1')
		const { port } = app.getHttpServer().address() as AddressInfo
		const pageId = crypto.randomUUID()
		const response = await fetch(`http://127.0.0.1:${port}/internal/notebook-pages/${pageId}/change`, {
			method: 'POST',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify({ userId: 'editor' }),
		})
		expect(response.status).toBe(204)
		expect(changed).toHaveBeenCalledWith(pageId, 'editor')
		const token = 'unit-test-internal-token-for-change-events'
		const originalToken = CONFIG.COLLAB_INTERNAL_TOKEN
		const persistedAt = '2026-12-26T12:00:00.000Z'
		const post = (sequence: string, credential: string) => fetch(
			`http://127.0.0.1:${port}/internal/notebook-pages/${pageId}/change-events`,
			{
				method: 'POST',
				headers: { 'content-type': 'application/json', authorization: `Bearer ${credential}` },
				body: JSON.stringify({ sequence, persistedAt }),
			},
		)
		try {
			CONFIG.COLLAB_INTERNAL_TOKEN = token
			expect((await post('5', 'wrong')).status).toBe(401)
			expect((await post('broken', token)).status).toBe(400)
			expect((await post('9223372036854775808', token)).status).toBe(400)
			expect(changed).toHaveBeenCalledTimes(1)
			expect((await post('9007199254740993', token)).status).toBe(204)
			expect(changed).toHaveBeenLastCalledWith(pageId, undefined, 9007199254740993n, new Date(persistedAt))
		} finally {
			CONFIG.COLLAB_INTERNAL_TOKEN = originalToken
		}
	} finally {
		await app.close()
		changed.mockRestore()
	}
})
