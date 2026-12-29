import { NotebookTrashCleanup } from './trash-cleanup'

function setup(shared = false) {
	const attachment = {
		findFirst: jest.fn().mockResolvedValue(shared ? { id: 'other' } : null),
	}
	const fileCleanup = { delete: jest.fn(), update: jest.fn() }
	const pageCleanup = { updateMany: jest.fn() }
	const tx = {
		attachment,
		fileCleanup,
		$queryRaw: jest.fn().mockResolvedValue([]),
		$executeRaw: jest.fn(),
	}
	const client = {
		$transaction: jest.fn(async (run) => run(tx)),
		$queryRaw: jest
			.fn()
			.mockResolvedValueOnce([{ id: 'page' }])
			.mockResolvedValueOnce([{ key: 'file' }]),
		$executeRaw: jest.fn(),
		pageCleanup,
		fileCleanup,
	}
	const recheck = jest.fn().mockResolvedValue(true)
	const deleteFile = jest.fn().mockResolvedValue(undefined)
	const worker = new NotebookTrashCleanup(
		{ client } as never,
		{ recheck } as never,
		{ deleteFile } as never,
	)
	return { worker, client, tx, recheck, deleteFile, fileCleanup, pageCleanup }
}

test('удаление тетради не трогает файл, который остался в копии', async () => {
	const { worker, tx, deleteFile, fileCleanup } = setup(true)
	await worker.run()
	expect(tx.attachment.findFirst).toHaveBeenCalledWith({
		where: { providerFileKey: 'file' },
		select: { id: true },
	})
	expect(deleteFile).not.toHaveBeenCalled()
	expect(fileCleanup.delete).toHaveBeenCalledWith({ where: { key: 'file' } })
})

test('подтверждение Collab оставляет запрет на повторное использование UUID страницы', async () => {
	const { worker, recheck, pageCleanup, deleteFile, fileCleanup } = setup()
	await worker.run()
	expect(recheck).toHaveBeenCalledWith('page')
	expect(pageCleanup.updateMany).toHaveBeenCalledWith({
		where: { id: 'page' },
		data: { availableAt: null },
	})
	expect(fileCleanup.update).toHaveBeenCalledWith({
		where: { key: 'file' },
		data: { deleting: true },
	})
	expect(deleteFile).toHaveBeenCalledWith('file')
})

test('при сбое Collab и файлового хранилища задания остаются для повтора', async () => {
	const { worker, recheck, pageCleanup, deleteFile, fileCleanup } = setup()
	recheck.mockRejectedValue(new Error('offline'))
	deleteFile.mockRejectedValue(new Error('offline'))
	await expect(worker.run()).rejects.toThrow()
	expect(pageCleanup.updateMany).not.toHaveBeenCalled()
	expect(fileCleanup.delete).not.toHaveBeenCalled()
	expect(deleteFile).toHaveBeenCalled()
})
