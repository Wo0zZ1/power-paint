import { MailRecipientController } from './mail-recipient.controller'

const id = 'a76e755e-78fc-4803-9eb3-91040fdfb367'
test('для неподтверждённой почты не запрашивает профиль и не возвращает адрес', async () => {
	const findFirst = jest.fn().mockResolvedValue(null)
	const getProfile = jest.fn()
	const controller = new MailRecipientController(
		{ client: { user: { findFirst } } } as never,
		{ getProfile } as never,
	)
	await expect(controller.get(id)).rejects.toMatchObject({ status: 404 })
	expect(findFirst).toHaveBeenCalledWith({
		where: { id, emailVerified: { not: null } },
		select: { email: true },
	})
	expect(getProfile).not.toHaveBeenCalled()
})
test('адрес берётся из аккаунта, а язык из профиля того же пользователя', async () => {
	const findFirst = jest
		.fn()
		.mockResolvedValue({ email: 'verified@example.org' })
	const getProfile = jest
		.fn()
		.mockResolvedValue({
			userId: id,
			email: 'old@example.org',
			locale: 'fr',
			name: 'Test',
		})
	const controller = new MailRecipientController(
		{ client: { user: { findFirst } } } as never,
		{ getProfile } as never,
	)
	await expect(controller.get(id)).resolves.toEqual({
		email: 'verified@example.org',
		locale: 'fr',
	})
	getProfile.mockResolvedValue({ userId: 'different', locale: 'en' })
	await expect(controller.get(id)).rejects.toMatchObject({ status: 503 })
})
