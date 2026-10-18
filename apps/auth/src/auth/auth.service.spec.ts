import { UnauthorizedException } from '@nestjs/common'

import * as hash from '../lib/hash'
import { hashPassword } from '../lib/hash'

import { AuthService } from './auth.service'
import type { AccountRepository } from './account.repository'
import type { SessionService } from '../session/session.service'

const PASSWORD = 'correct horse battery staple'

const build = (password: string) => {
	const accounts = {
		findByEmail: jest.fn().mockResolvedValue({
			id: 'user-1',
			email: 'user@example.com',
			password,
		}),
	}

	const sessions = { create: jest.fn().mockResolvedValue({ sessionToken: 'token' }) }

	const service = new AuthService(
		accounts as unknown as AccountRepository,
		sessions as unknown as SessionService,
	)

	return { service, accounts, sessions }
}

describe('AuthService sign in', () => {
	test('Должен пускать по верному паролю и создавать сессию', async () => {
		const { service, sessions } = build(await hashPassword(PASSWORD))

		await service.signIn({ email: 'user@example.com', password: PASSWORD })

		expect(sessions.create).toHaveBeenCalledWith('user-1')
	})

	test('Не должен создавать сессию при неверном пароле', async () => {
		const { service, sessions } = build(await hashPassword(PASSWORD))

		await expect(
			service.signIn({ email: 'user@example.com', password: 'wrong' }),
		).rejects.toThrow(UnauthorizedException)

		expect(sessions.create).not.toHaveBeenCalled()
	})

	test('Должен отвечать одинаково на неизвестный email и на неверный пароль', async () => {
		const { service, accounts } = build(await hashPassword(PASSWORD))
		accounts.findByEmail.mockResolvedValue(null)

		await expect(
			service.signIn({ email: 'nobody@example.com', password: PASSWORD }),
		).rejects.toThrow('Invalid credentials')
	})

	test('Должен считать хеш и на неизвестный email - иначе время ответа выдаёт адрес', async () => {
		const verify = jest.spyOn(hash, 'verifyPassword')
		const { service, accounts } = build(await hashPassword(PASSWORD))
		accounts.findByEmail.mockResolvedValue(null)

		await expect(
			service.signIn({ email: 'nobody@example.com', password: PASSWORD }),
		).rejects.toThrow('Invalid credentials')

		expect(verify).toHaveBeenCalled()
		verify.mockRestore()
	})
})
