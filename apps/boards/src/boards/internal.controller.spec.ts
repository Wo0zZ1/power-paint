import { InternalBoardsController } from './internal.controller'

test('Проверка копии подтверждает существование даже закрытой доски', async () => {
	const findById = jest.fn().mockResolvedValueOnce({ accessLevel: 'private' }).mockResolvedValueOnce(null)
	const controller = new InternalBoardsController({ findStored: findById } as never, {} as never)
	expect(await controller.exists('private')).toEqual({ id: 'private', exists: true })
	expect(await controller.exists('missing')).toEqual({ id: 'missing', exists: false })
})
