import { createServer, request as httpRequest } from 'node:http'
import type { IncomingMessage, Server } from 'node:http'
import type { AddressInfo } from 'node:net'

import express from 'express'

import { createCollabProxy, selectReplica } from './collabProxy'
import { USER_ID_HEADER } from './identity.middleware'

const listen = async (server: Server) => {
	server.listen(0)
	await new Promise(resolve => server.once('listening', resolve))

	return (server.address() as AddressInfo).port
}

// collab в миниатюре: запоминает, с какой личностью к нему пришёл апгрейд.
const startCollab = async () => {
	const identities: (string | undefined)[] = []
	const server = createServer()

	server.on('upgrade', (request: IncomingMessage, socket) => {
		identities.push(request.headers[USER_ID_HEADER] as string | undefined)
		socket.end('HTTP/1.1 101 Switching Protocols\r\n\r\n')
	})

	return { identities, port: await listen(server), server }
}

const startGateway = async (collabPort: number, replicas?: string[]) => {
	const collab = createCollabProxy({
		target: `http://127.0.0.1:${collabPort}`,
		replicas,
		// Настоящая проверка сессии - сетевой запрос, и личность появляется не сразу.
		identify: async request => {
			await new Promise(resolve => setTimeout(resolve, INTROSPECT_DELAY_MS))
			request.headers[USER_ID_HEADER] = 'user-1'
		},
	})

	const app = express()
	app.use(collab.middleware)
	app.use((_, response) => {
		response.send('web')
	})

	const server = createServer(app)
	collab.attachUpgrade(server)

	return { port: await listen(server), server }
}

const UPGRADE_WAIT_MS = 1000
const INTROSPECT_DELAY_MS = 20

// Ответа на апгрейд может не быть вовсе - тогда ждём недолго и смотрим, что дошло до collab.
const upgrade = (port: number, path = '/collab') =>
	new Promise<void>(resolve => {
		const request = httpRequest({
			port,
			path,
			headers: { Connection: 'Upgrade', Upgrade: 'websocket' },
		})
		const done = () => {
			request.destroy()
			resolve()
		}

		request.on('upgrade', (_, socket) => {
			socket.destroy()
			done()
		})
		request.on('error', done)
		setTimeout(done, UPGRADE_WAIT_MS)
		request.end()
	})

const stop = (server: Server) => {
	server.closeAllConnections()
	server.close()
}

describe('collabProxy', () => {
	test('Апгрейд несёт личность и после обычных запросов через шлюз - иначе вошедший пользователь не откроет свою приватную доску', async () => {
		const collab = await startCollab()
		const gateway = await startGateway(collab.port)

		await fetch(`http://127.0.0.1:${gateway.port}/dashboard`)
		await upgrade(gateway.port)

		stop(gateway.server)
		stop(collab.server)

		expect(collab.identities).toEqual(['user-1'])
	})

	test('Internal state API недоступен через публичный gateway', async () => {
		const collab = await startCollab()
		const gateway = await startGateway(collab.port)

		const response = await fetch(`http://127.0.0.1:${gateway.port}/internal/documents/notebook-page:test`)

		stop(gateway.server)
		stop(collab.server)
		expect(await response.text()).toBe('web')
	})
})

describe('selectReplica', () => {
	const replicas = ['http://collab:3005', 'http://collab-secondary:3005']
	const fallback = 'http://legacy'
	test('Все соавторы попадают на одну реплику независимо от порядка параметров', () => {
		const routes = new Set()
		for (let i = 0; i < 67; i++) {
			const first = selectReplica('/collab/?board=' + i + '&client=1', fallback, replicas)
			expect(selectReplica('/collab/?client=2&board=' + i, fallback, replicas)).toBe(first)
			routes.add(first)
		}
		expect(routes).toEqual(new Set(replicas))
	})

	test('Поддерживает старые клиенты и одну реплику', () => {
		expect(selectReplica('/collab/', fallback, replicas)).toBe(fallback)
		expect(selectReplica('/collab/?board=x', fallback, [])).toBe(fallback)
	})
})

test('Шлюз использует параметр доски из URL браузера и сохраняет личность клиента', async () => {
	const fallback = await startCollab()
	const chosen = await startCollab()
	const gateway = await startGateway(fallback.port, ['http://127.0.0.1:' + chosen.port])
	try {
		await upgrade(gateway.port, '/collab?board=802faf09-a5b0-4569-b285-77e5b2a0577a')
		expect(chosen.identities).toEqual(['user-1'])
		expect(fallback.identities).toEqual([])
	} finally {
		stop(gateway.server)
		stop(chosen.server)
		stop(fallback.server)
	}
})
