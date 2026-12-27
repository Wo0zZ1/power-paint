import { createHash } from 'node:crypto'
import type { IncomingMessage, Server } from 'node:http'
import type { Socket } from 'node:net'

import { createProxyMiddleware } from 'http-proxy-middleware'

import { USER_ID_HEADER } from './identity.middleware'

export const selectReplica = (url: string, target: string, replicas: string[]) => {
	if (!replicas.length) return target
	const board = new URLSearchParams(url.split('?', 2)[1]).get('board')
	if (!board) return target

	const hash = createHash('sha256').update(board).digest().readUInt32BE()
	return replicas[hash % replicas.length]
}

/**
 * Proxies collab traffic. Upgrades are routed only through `attachUpgrade`, so the
 * identity is set before the socket reaches collab.
 *
 * @param target collab service URL
 * @param replicas ordered list of trusted collab endpoints
 * @param identify sets the identity headers on the upgrade request
 * @returns the HTTP middleware and the hook that wires upgrades to the server
 */
export const createCollabProxy = ({
	target,
	replicas = [],
	identify,
}: {
	target: string
	replicas?: string[]
	identify: (request: IncomingMessage) => Promise<void>
}) => {
	// ws: true не ставится намеренно: с ним прокси после первого же HTTP-запроса
	// сам подписывается на upgrade и пропускает сокет в collab раньше, чем
	// проверка сессии успевает проставить личность.
	const proxy = createProxyMiddleware({
		target,
		pathFilter: '/collab/**',
		router: request => selectReplica(request.url ?? '', target, replicas),
		changeOrigin: true,
		on: {
			proxyReqWs: (proxyReq, request) => {
				const userId = (request.headers as Record<string, string>)[USER_ID_HEADER]

				if (userId) proxyReq.setHeader(USER_ID_HEADER, userId)
			},
		},
	})

	const attachUpgrade = (server: Server) =>
		server.on('upgrade', async (request, socket, head) => {
			await identify(request)

			// Node типизирует сокет апгрейда как Duplex, но у HTTP-сервера это всегда net.Socket.
			proxy.upgrade(request, socket as Socket, head)
		})

	return { middleware: proxy, attachUpgrade }
}
