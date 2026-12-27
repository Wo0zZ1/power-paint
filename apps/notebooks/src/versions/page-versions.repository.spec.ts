import type { PrismaService } from '../prisma.service'

import { PageVersionsRepository } from './page-versions.repository'

const state = new Uint8Array([0, 0])
const now = new Date('2026-11-22T00:00:00.000Z')
const cutoff = new Date('2026-10-23T00:00:00.000Z')

const setup = () => {
	const pageVersion = {
		findFirst: jest.fn().mockResolvedValue(null),
		findMany: jest.fn().mockResolvedValue([{ id: 'overflow' }]),
		create: jest.fn().mockResolvedValue({ id: 'new' }),
		deleteMany: jest.fn(),
	}
	const notebookPage = {
		updateMany: jest.fn(),
		findUnique: jest.fn(),
	}
	const transaction = { pageVersion, notebookPage, $queryRaw: jest.fn().mockResolvedValue([{ id: 'page' }]) }
	const client = { pageVersion, $transaction: async (run: (tx: typeof transaction) => unknown) => run(transaction) }
	return { pageVersion, notebookPage, repository: new PageVersionsRepository({ client } as unknown as PrismaService) }
}

describe('PageVersionsRepository', () => {
	beforeEach(() => jest.useFakeTimers({ now }))
	afterEach(() => jest.useRealTimers())

	test('Не сохраняет automatic, если байты совпадают с последней версией', async () => {
		const { repository, pageVersion } = setup()
		pageVersion.findFirst.mockResolvedValue({ state: state.slice() })

		await repository.saveAutomatic('page', state, 'user')

		expect(pageVersion.create).not.toHaveBeenCalled()
	})

	test('Запрашивает для списка только metadata и пропускает только automatic старше cutoff', async () => {
		const { repository, pageVersion } = setup()

		await repository.list('page')

		expect(pageVersion.findMany).toHaveBeenCalledWith(expect.objectContaining({
			where: { pageId: 'page', OR: [{ type: 'named' }, { createdAt: { gte: cutoff } }] },
			select: { id: true, pageId: true, type: true, name: true, createdBy: true, createdAt: true },
		}))
	})

	test('Оставляет до 50 automatic за последние 30 дней', async () => {
		const { repository, pageVersion } = setup()

		await repository.saveAutomatic('page', state, 'user')

		expect(pageVersion.create).toHaveBeenCalledWith(expect.objectContaining({
			data: { pageId: 'page', type: 'automatic', state, name: null, createdBy: 'user' },
		}))
		expect(pageVersion.findMany).toHaveBeenCalledWith(expect.objectContaining({
			where: { pageId: 'page', type: 'automatic' },
			skip: 50,
			orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
		}))
		expect(pageVersion.deleteMany).toHaveBeenCalledWith({
			where: {
				pageId: 'page', type: 'automatic',
				OR: [{ createdAt: { lt: cutoff } }, { id: { in: ['overflow'] } }],
			},
		})
	})

	test('Сохраняет именованные версии с одинаковым state вне automatic retention', async () => {
		const { repository, pageVersion } = setup()
		for (let index = 0; index < 51; index++) {
			await repository.saveNamed('page', state, 'user', `Version ${index}`)
		}

		expect(pageVersion.create).toHaveBeenCalledTimes(51)
		expect(pageVersion.deleteMany).not.toHaveBeenCalled()
		await repository.pruneExpired()
		expect(pageVersion.deleteMany).toHaveBeenCalledWith({
			where: { type: 'automatic', createdAt: { lt: cutoff } },
		})
	})

	test('Не сохраняет backup, если между проверкой и restore изменилась ревизия', async () => {
		const { repository, pageVersion, notebookPage } = setup()
		const page = { id: 'page', revision: 7, deletedAt: null }
		notebookPage.updateMany.mockResolvedValue({ count: 0 })
		notebookPage.findUnique.mockResolvedValue(page)

		await expect(repository.reserveRestore('page', 6, state, 'user')).rejects.toMatchObject({
			statusCode: 409, code: 'REVISION_CONFLICT', page,
		})
		expect(notebookPage.updateMany).toHaveBeenCalledWith({
			where: { id: 'page', revision: 6, deletedAt: null },
			data: { revision: { increment: 1 } },
		})
		expect(pageVersion.create).not.toHaveBeenCalled()
	})
})
