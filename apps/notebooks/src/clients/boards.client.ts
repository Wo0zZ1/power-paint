import { Injectable, ServiceUnavailableException } from '@nestjs/common'
import type { AccessRole } from '@power-paint/contracts'

import { CONFIG } from '../config'

@Injectable()
export class BoardsClient {
	async visibleWorkspaceIds(userId?: string): Promise<string[]> {
		const url = new URL('/internal/workspaces/visible', CONFIG.BOARDS_SERVICE_URL)
		if (userId) url.searchParams.set('userId', userId)
		const response = await fetch(url, {
			signal: AbortSignal.timeout(CONFIG.ACCESS_CHECK_TIMEOUT_MS),
		}).catch(() => null)
		if (!response?.ok) throw new ServiceUnavailableException('Failed to resolve visible workspaces')
		return response.json()
	}

	async participantWorkspaceIds(viewer: string, participant: string): Promise<string[]> {
		const url = new URL('/internal/workspaces/participating', CONFIG.BOARDS_SERVICE_URL)
		url.searchParams.set('viewer', viewer)
		url.searchParams.set('participant', participant)
		const response = await fetch(url, {
			signal: AbortSignal.timeout(CONFIG.ACCESS_CHECK_TIMEOUT_MS),
		}).catch(() => null)
		if (!response?.ok)
			throw new ServiceUnavailableException('Failed to resolve participant workspaces')
		return response.json()
	}

	async workspaceParticipants(id: string): Promise<string[]> {
		const url = new URL(`/internal/workspaces/${id}/participants`, CONFIG.BOARDS_SERVICE_URL)
		const response = await fetch(url, {
			signal: AbortSignal.timeout(CONFIG.ACCESS_CHECK_TIMEOUT_MS),
		}).catch(() => null)
		if (!response?.ok)
			throw new ServiceUnavailableException('Failed to resolve workspace participants')
		return response.json()
	}

	async getWorkspaceAccess(workspaceId: string, userId?: string): Promise<AccessRole> {
		return this.getAccess('workspaces', workspaceId, userId)
	}

	getBoardAccess(id: string, userId?: string) {
		return this.getAccess('boards', id, userId)
	}

	private async getAccess(kind: 'boards' | 'workspaces', id: string, userId?: string): Promise<AccessRole> {
		const url = new URL(
			`/internal/${kind}/${id}/access`,
			CONFIG.BOARDS_SERVICE_URL,
		)
		if (userId) url.searchParams.set('userId', userId)

		const response = await fetch(url, {
			signal: AbortSignal.timeout(CONFIG.ACCESS_CHECK_TIMEOUT_MS),
		}).catch(() => null)

		if (response?.status === 404) return 'NONE'
		if (!response?.ok)
			throw new ServiceUnavailableException(`Failed to resolve ${kind} access`)

		const { accessRole } = (await response.json()) as { accessRole: AccessRole }
		return accessRole
	}
}
