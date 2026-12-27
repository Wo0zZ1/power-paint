import type { AddressInfo } from 'node:net'

import { ForbiddenException, Module } from '@nestjs/common'
import type { INestApplication } from '@nestjs/common'
import { APP_PIPE, NestFactory } from '@nestjs/core'
import { ZodValidationPipe } from 'nestjs-zod'

import type { CollabClient } from '../clients/collab.client'
import type { PagesService } from '../pages/pages.service'

import type { PageVersionsRepository } from './page-versions.repository'
import { VersionsController } from './versions.controller'
import { VersionsService } from './versions.service'

const page = {
	id: 'page', notebookId: 'notebook', title: 'Page', revision: 4,
}
const version = {
	id: 'version', pageId: page.id, type: 'named', name: 'Draft',
	createdBy: 'editor', createdAt: '2026-11-22T00:00:00.000Z',
}
const versionState = new Uint8Array([1, 2])
const liveState = new Uint8Array([3, 4])
const restoredState = new Uint8Array([5, 6])

describe('VersionsController', () => {
	let app: INestApplication
	let base: string
	const versions = {
		list: jest.fn().mockResolvedValue([version]),
		find: jest.fn().mockResolvedValue({ ...version, state: versionState }),
		saveNamed: jest.fn().mockResolvedValue(version),
		reserveRestore: jest.fn().mockResolvedValue({ ...page, revision: 5 }),
		saveRestored: jest.fn().mockResolvedValue({ ...version, id: 'restored' }),
	}
	const collab = {
		getState: jest.fn().mockResolvedValue(liveState),
		preview: jest.fn().mockResolvedValue({ text: 'Version text' }),
		restore: jest.fn().mockResolvedValue(restoredState),
	}

	beforeAll(async () => {
		const pages = {
			async getOne(_: string, userId?: string) {
				if (userId === 'stranger') throw new ForbiddenException()
				return { page, accessRole: userId === 'viewer' ? 'VIEWER' : 'EDITOR' }
			},
		} as unknown as PagesService
		const service = new VersionsService(
			pages, versions as unknown as PageVersionsRepository, collab as unknown as CollabClient,
		)

		@Module({
			controllers: [VersionsController],
			providers: [
				{ provide: VersionsService, useValue: service },
				{ provide: APP_PIPE, useClass: ZodValidationPipe },
			],
		})
		class TestModule {}

		app = await NestFactory.create(TestModule, { logger: false })
		await app.listen(0, '127.0.0.1')
		const { port } = app.getHttpServer().address() as AddressInfo
		base = `http://127.0.0.1:${port}/api/notebook-pages/page/versions`
	})

	beforeEach(() => jest.clearAllMocks())
	afterAll(async () => app?.close())

	const get = (path: string, actor: string) =>
		fetch(base + path, { headers: { 'x-user-id': actor } })

	const post = (path: string, data: object, actor?: string) =>
		fetch(base + path, {
			method: 'POST',
			headers: { 'content-type': 'application/json', ...(actor && { 'x-user-id': actor }) },
			body: JSON.stringify(data),
		})

	test('VIEWER получает список без бинарных данных и текстовый preview', async () => {
		const list = await get('', 'viewer')
		const preview = await get('/version', 'viewer')

		expect(list.status).toBe(200)
		expect(preview.status).toBe(200)
		expect(await list.json()).toEqual([version])
		expect(await preview.json()).toEqual({ version, text: 'Version text' })
		expect(collab.preview).toHaveBeenCalledWith(page.id, versionState)
	})

	test('Запрещает список и preview пользователю без доступа к странице', async () => {
		expect((await get('', 'stranger')).status).toBe(403)
		expect((await get('/version', 'stranger')).status).toBe(403)
		expect(versions.list).not.toHaveBeenCalled()
		expect(versions.find).not.toHaveBeenCalled()
	})

	test.each([['viewer', 403], ['stranger', 403], [undefined, 401]] as const)(
		'Запрещает снимок и restore для %s с HTTP %s',
		async (actor, status) => {
			expect((await post('', { name: 'Draft' }, actor)).status).toBe(status)
			expect((await post('/version/restore', { expectedRevision: 4 }, actor)).status).toBe(status)
			expect(collab.getState).not.toHaveBeenCalled()
			expect(collab.restore).not.toHaveBeenCalled()
		},
	)

	test('EDITOR создаёт версию из актуального state collab', async () => {
		const response = await post('', { name: '  Draft  ' }, 'editor')
		expect(response.status).toBe(201)
		expect(await response.json()).toEqual(version)
		expect(versions.saveNamed).toHaveBeenCalledWith(page.id, liveState, 'editor', 'Draft')
		expect((await post('', { name: '   ' }, 'editor')).status).toBe(400)
	})

	test('Stale restore возвращает 409 и актуальную страницу до чтения state', async () => {
		const response = await post('/version/restore', { expectedRevision: 3 }, 'editor')
		expect(response.status).toBe(409)
		expect(await response.json()).toEqual({ statusCode: 409, code: 'REVISION_CONFLICT', page })
		expect(collab.getState).not.toHaveBeenCalled()
		expect(collab.restore).not.toHaveBeenCalled()
		expect(versions.reserveRestore).not.toHaveBeenCalled()
	})

	test('Restore сохраняет текущий state перед применением и записывает результат в историю', async () => {
		const response = await post('/version/restore', { expectedRevision: 4 }, 'editor')

		expect(response.status).toBe(200)
		expect(versions.reserveRestore).toHaveBeenCalledWith(page.id, 4, liveState, 'editor')
		expect(collab.restore).toHaveBeenCalledWith(page.id, versionState, liveState, 'editor')
		expect(versions.saveRestored).toHaveBeenCalledWith(page.id, restoredState, 'editor')
		expect(versions.reserveRestore.mock.invocationCallOrder[0]).toBeLessThan(collab.restore.mock.invocationCallOrder[0])
		expect(await response.json()).toEqual({ page: { ...page, revision: 5 }, version: { ...version, id: 'restored' } })
	})
})
