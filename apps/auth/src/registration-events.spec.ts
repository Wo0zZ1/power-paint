import { EVENT_STREAMS, userCreatedSchema } from '@power-paint/contracts'

import { EventsService } from './events.service'
import { hashValue } from './lib/hash'
import { OauthService } from './oauth/oauth.service'
import type { OAuthProvider } from './oauth/providers'
import { SignupService } from './signup/signup.service'

jest.mock('./email/templates/signup', () => ({ SignupEmail: jest.fn() }))
jest.mock('./email/mailer.service', () => ({ MailerService: jest.fn() }))
jest.mock('@power-paint/events', () => ({
	createPublisher: () => ({ publish: mockPublish }),
}))

const mockPublish = jest.fn()
const id = 'a76e755e-78fc-4803-9eb3-91040fdfb367'
const email = 'user@example.com'
const users = { createProfile: jest.fn() }
const sessions = { create: jest.fn() }

afterEach(() => {
	jest.restoreAllMocks()
	jest.clearAllMocks()
})

function expectRegistration() {
	expect(mockPublish).toHaveBeenCalledTimes(1)
	const [stream, payload] = mockPublish.mock.calls[0]
	expect(stream).toBe(EVENT_STREAMS.USER_CREATED)
	expect(userCreatedSchema.parse(payload)).toEqual({
		userId: id,
		name: 'Test User',
		registration: true,
	})
}

test('регистрация по почте публикует событие для приветствия после подтверждения кода', async () => {
	const signups = {
		incrementAttempts: jest.fn().mockResolvedValue({
			email,
			firstName: 'Test',
			lastName: 'User',
			codeHash: hashValue('123456'),
			attempts: 1,
			expiresAt: new Date(Date.now() + 60_000),
		}),
		createAccount: jest.fn().mockResolvedValue({ id, email }),
		deletePending: jest.fn(),
	}
	const service = new SignupService(
		signups as never,
		{} as never,
		users as never,
		sessions as never,
		new EventsService(),
	)
	await service.verify('pending', '123456')
	expectRegistration()
})

test.each([
	['создание нового аккаунта', false, false, true],
	['вход через привязанный аккаунт', true, false, false],
	['привязка к существующей почте', false, true, false],
] as const)(
	'OAuth, %s — приветствие только при регистрации',
	async (_, linked, existing, registration) => {
		jest
			.spyOn(global, 'fetch')
			.mockResolvedValue(Response.json({ access_token: 'access' }))
		const provider = {
			id: 'github',
			tokenUrl: 'https://provider.test/token',
			fetchProfile: jest
				.fn()
				.mockResolvedValue({
					providerAccountId: 'gh-1',
					email,
					name: 'Test User',
				}),
		} as unknown as OAuthProvider
		const accounts = {
			findAccount: jest.fn().mockResolvedValue(linked ? { userId: id } : null),
			findUserByEmail: jest.fn().mockResolvedValue(existing ? { id } : null),
			createUser: jest.fn().mockResolvedValue({ id }),
			linkAccount: jest.fn(),
		}
		const service = new OauthService(
			accounts as never,
			users as never,
			sessions as never,
			new EventsService(),
		)
		await service.signIn(provider, 'code')
		expect(sessions.create).toHaveBeenCalledWith(id)
		if (registration) expectRegistration()
		else expect(mockPublish).not.toHaveBeenCalled()
	},
)
