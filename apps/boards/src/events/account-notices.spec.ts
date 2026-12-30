import { accessRecipients, userCreatedSchema } from '@power-paint/contracts'
import { WorkspaceRepository } from '../workspaces/workspace.repository'
import { UserCreatedListener } from './userCreated.listener'

test('только событие новой регистрации создаёт одно приветствие даже при повторной доставке', async () => {
	const createMany = jest.fn()
	const welcome = jest.fn()
	const listener = new UserCreatedListener(
		new WorkspaceRepository({
			client: {
				workspace: { createMany },
				boardNotice: { createMany: welcome },
			},
		} as never),
	)
	const user = { userId: 'a76e755e-78fc-4803-9eb3-91040fdfb367', name: 'User' }
	await listener.createPersonalWorkspace(user)
	expect(welcome).not.toHaveBeenCalled()
	const event = userCreatedSchema.parse({ ...user, registration: true })
	await listener.createPersonalWorkspace(event)
	await listener.createPersonalWorkspace(event)
	expect(welcome).toHaveBeenCalledTimes(2)
	expect(welcome).toHaveBeenCalledWith({
		data: {
			recipientId: user.userId,
			kind: 'welcome',
			welcomeFor: user.userId,
		},
		skipDuplicates: true,
	})
})

const current = {
	ownerId: 'owner',
	accessLevel: 'private',
	members: [
		{ userId: 'alice', role: 'editor' },
		{ userId: 'bob', role: 'viewer' },
	],
}

test('повтор тех же прав и перестановка участников не создают уведомлений', () => {
	expect(
		accessRecipients(current, { members: [...current.members].reverse() }),
	).toEqual([])
})

test('адресаты включают добавленных, удалённых и сменивших роль без повторов', () => {
	expect(
		accessRecipients(current, {
			members: [
				{ userId: 'alice', role: 'admin' },
				{ userId: 'new', role: 'editor' },
			],
		}).sort(),
	).toEqual(['alice', 'bob', 'new'])
	expect(
		accessRecipients(current, {
			accessLevel: 'public_view',
			ownerId: 'bob',
		}).sort(),
	).toEqual(['alice', 'bob', 'owner'])
})
