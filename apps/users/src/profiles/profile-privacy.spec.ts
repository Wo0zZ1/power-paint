import { ProfilesService } from './profiles.service'

test('Почта доступна только в личном профиле, включая поиск и пачку участников', async () => {
	const row = {
		userId: 'owner',
		email: 'private@example.org',
		name: 'Alex',
		phone: '123',
		locale: 'ru',
	}
	const service = new ProfilesService({
		findById: async () => row,
		findManyByIds: async () => [row],
		search: async () => [row],
	} as never)
	for (const profile of [
		await service.getOne('owner'),
		...(await service.getMany(['owner'])),
		...(await service.search('Alex', 10)),
	]) {
		expect(profile).not.toHaveProperty('email')
		expect(profile).not.toHaveProperty('phone')
		expect(profile).toMatchObject({ id: 'owner', name: 'Alex' })
	}
	expect(await service.getOwn('owner')).toMatchObject({
		email: row.email,
		phone: row.phone,
	})
})
