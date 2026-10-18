import { hashPassword, hashValue, verifyPassword } from './hash'

describe('password hashing', () => {
	test('Должен принимать пароль, захешированный этой же функцией', async () => {
		const stored = await hashPassword('correct horse battery staple')

		await expect(
			verifyPassword('correct horse battery staple', stored),
		).resolves.toBe(true)
	})

	test('Должен отвергать неверный пароль', async () => {
		const stored = await hashPassword('correct horse battery staple')

		await expect(verifyPassword('wrong password', stored)).resolves.toBe(false)
	})

	test('Должен давать разные хеши одному паролю - соль случайная', async () => {
		const first = await hashPassword('same password')
		const second = await hashPassword('same password')

		expect(first).not.toBe(second)
	})

	test('Должен хранить параметры в самом хеше', async () => {
		const stored = await hashPassword('any')

		expect(stored.startsWith('scrypt$65536$8$2$')).toBe(true)
		expect(stored.split('$')).toHaveLength(6)
	})

	test('Должен отвергать хеш с неизвестным алгоритмом', async () => {
		await expect(verifyPassword('any', 'bcrypt$10$salt$hash')).resolves.toBe(false)
	})
})

describe('one-time code hashing', () => {
	// Коды остаются на быстром хеше намеренно: они живут 15 минут,
	// одноразовые и ограничены числом попыток.
	test('Должен давать один и тот же хеш одному коду', () => {
		expect(hashValue('123456')).toBe(hashValue('123456'))
	})
})
