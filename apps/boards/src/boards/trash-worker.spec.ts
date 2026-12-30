import { startTrashWorker } from '@power-paint/db/client'

beforeEach(() => {
	jest.useFakeTimers()
})
afterEach(() => jest.useRealTimers())

test('воркер не перекрывает проходы и снимает таймер при остановке', async () => {
	let finish!: () => void
	const run = jest.fn(
		() =>
			new Promise<void>((resolve) => {
				finish = resolve
			}),
	)
	const stop = startTrashWorker(run)
	await jest.advanceTimersByTimeAsync(120_000)
	expect(run).toHaveBeenCalledTimes(1)
	finish()
	await stop()
	await jest.advanceTimersByTimeAsync(120_000)
	expect(run).toHaveBeenCalledTimes(1)
	expect(jest.getTimerCount()).toBe(0)
})

test('после ошибки базы следующая попытка выполняется по расписанию', async () => {
	const log = jest.spyOn(console, 'error').mockImplementation(() => {})
	const run = jest
		.fn()
		.mockRejectedValueOnce(new Error('Unavailable'))
		.mockResolvedValue(undefined)
	try {
		const stop = startTrashWorker(run)
		await jest.advanceTimersByTimeAsync(61_000)
		await stop()
		expect(run).toHaveBeenCalledTimes(2)
		expect(log).toHaveBeenCalled()
	} finally {
		log.mockRestore()
	}
})
