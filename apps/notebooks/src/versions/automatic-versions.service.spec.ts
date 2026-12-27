import { AutomaticVersionsService } from './automatic-versions.service'
import type { PageVersionsRepository } from './page-versions.repository'
import type { VersionsService } from './versions.service'
import { VersionJobsRepository, finishSnapshot, type SnapshotClaim } from './version-jobs.repository'
import type { VersionJob } from '@power-paint/db'

const minute = 60_000

describe('AutomaticVersionsService', () => {
	const captureAutomatic = jest.fn().mockResolvedValue(undefined)
	let service: AutomaticVersionsService

	beforeEach(async () => {
		jest.useFakeTimers({ now: 0 })
		captureAutomatic.mockClear()
		let job: VersionJob | null = null
		const tx = {
			$queryRaw: async () => [{ id: 'page', next: job?.nextChange, last: job?.lastChange }],
			versionJob: {
				findUnique: async () => job,
				upsert: async ({ create }: { create: VersionJob }) => { job = { ...job, ...create } },
				update: async ({ data }: { data: Partial<VersionJob> }) => { job = { ...job!, ...data } },
			},
		}
		const jobs = new VersionJobsRepository({
			client: { $transaction: (run: (transaction: typeof tx) => unknown) => run(tx) },
		} as never)
		jest.spyOn(jobs, 'claim').mockImplementation(async () => {
			if (!job?.availableAt || job.lease || job.availableAt.getTime() > Date.now()) return []
			job.lease = 'lease'
			return [{ ...job, lease: 'lease', revision: 1 }]
		})
		service = new AutomaticVersionsService(
			{ captureAutomatic: async (claim: SnapshotClaim) => {
				await captureAutomatic(claim.pageId, claim.userId ?? undefined)
				await finishSnapshot(tx as never, claim)
			} } as unknown as VersionsService,
			{ pruneExpired: jest.fn() } as unknown as PageVersionsRepository,
			jobs,
		)
		service.onModuleInit()
		await jest.advanceTimersByTimeAsync(0)
	})

	afterEach(() => {
		service.onModuleDestroy()
		jest.useRealTimers()
	})

	test('Снимает версию через пять минут после последнего уведомления', async () => {
		await service.changed('page', 'first')
		await jest.advanceTimersByTimeAsync(4 * minute)
		await service.changed('page', 'last')
		await jest.advanceTimersByTimeAsync(5 * minute - 1)
		expect(captureAutomatic).not.toHaveBeenCalled()
		await jest.advanceTimersByTimeAsync(1)
		expect(captureAutomatic.mock.calls).toEqual([['page', 'last']])
	})

	test('Повторная доставка после потери подтверждения не переносит срок', async () => {
		await service.changed('page', 'editor', 7n, new Date())
		await jest.advanceTimersByTimeAsync(4 * minute)
		await service.changed('page', 'duplicate', 7n, new Date())
		await jest.advanceTimersByTimeAsync(minute)
		expect(captureAutomatic.mock.calls).toEqual([['page', 'editor']])
	})

	test('При непрерывных изменениях снимает версию на каждой 30-й минуте', async () => {
		await service.changed('page')
		for (let elapsed = 1; elapsed <= 60; elapsed++) {
			await jest.advanceTimersByTimeAsync(minute)
			await service.changed('page')
			expect(captureAutomatic).toHaveBeenCalledTimes(Math.floor(elapsed / 30))
		}
	})

	test('Снимает изменение, поступившее во время сохранения предыдущей версии', async () => {
		let complete!: () => void
		captureAutomatic.mockImplementationOnce(() => new Promise<void>(resolve => { complete = resolve }))
		await service.changed('page', 'first')
		await jest.advanceTimersByTimeAsync(5 * minute)
		await service.changed('page', 'next')
		complete()
		await jest.advanceTimersByTimeAsync(5 * minute)
		expect(captureAutomatic.mock.calls).toEqual([['page', 'first'], ['page', 'next']])
	})
})
