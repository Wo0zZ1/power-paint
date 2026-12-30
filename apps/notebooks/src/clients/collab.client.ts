import { createHash } from 'node:crypto'

import { Injectable, ServiceUnavailableException } from '@nestjs/common'
import { z } from 'zod'

import { CONFIG } from '../config'

// encodeStateAsUpdate(new Y.Doc()) для страницы, которую ещё не открывали.
const emptyState = () => new Uint8Array([0, 0])
const previewSchema = z.object({ text: z.string(), content: z.string().optional(), diffText: z.string().optional() })
// Direct connection ждёт запись и синхронизацию Redis при transact и disconnect.
const RESTORE_TIMEOUT_MS = 15_000

@Injectable()
export class CollabClient {
	async recheck(pageId: string) {
		const response = await this.request(pageId, 'recheck', { method: 'POST', redirect: 'error' })
		if (response.status !== 204) throw this.unavailable()
	}

	async invalidatePages(ids: string[]) {
		const batchSize = 100
		for (let i = 0; i < ids.length; i += batchSize) {
			const response = await this.fetchInternal('/internal/documents/invalidate-pages', {
				method: 'POST',
				headers: { 'x-page-ids': ids.slice(i, i + batchSize).join(',') },
			})
			if (!response.ok) throw this.unavailable()
		}
	}

	async seedCopy(pageId: string, state: Uint8Array) {
		const response = await this.request(pageId, 'duplicate', {
			method: 'POST',
			headers: { 'content-type': 'application/octet-stream' },
			body: Uint8Array.from(state),
		})
		if (!response.ok) throw this.unavailable()
	}
	async backlinks(targets: string[]) {
		const params = new URLSearchParams()
		for (const target of targets) params.append('href', target)
		const response = await this.fetchInternal('/internal/documents/backlinks?' + params)
		if (!response.ok) throw this.unavailable()
		const ids = z.array(z.uuid()).safeParse(await response.json().catch(() => null))
		if (!ids.success) throw this.unavailable()
		return ids.data
	}

	async getState(pageId: string): Promise<Uint8Array> {
		const response = await this.request(pageId)
		if (response.status === 404) return emptyState()
		if (!response.ok) throw this.unavailable()
		return this.state(response)
	}

	async preview(pageId: string, content: Uint8Array): Promise<z.infer<typeof previewSchema>> {
		const response = await this.postState(pageId, 'preview', content)
		if (!response.ok) throw this.unavailable()
		const data: unknown = await response.json().catch(() => null)
		const preview = previewSchema.safeParse(data)
		if (!preview.success) throw this.unavailable()
		return preview.data
	}

	async restore(
		pageId: string,
		content: Uint8Array,
		current: Uint8Array,
		userId: string,
		recoveryId?: string,
	): Promise<Uint8Array | null> {
		const response = await this.postState(pageId, 'restore', content, {
			'x-expected-state-sha256': createHash('sha256').update(current).digest('hex'),
			'x-user-id': userId,
			...(recoveryId && { 'x-content-recovery-id': recoveryId }),
		})
		if (response.status === 409) return null
		if (!response.ok) throw this.unavailable()
		return this.state(response)
	}

	private postState(
		pageId: string,
		action: 'preview' | 'restore',
		content: Uint8Array,
		headers?: Record<string, string>,
	) {
		return this.request(pageId, action, {
			method: 'POST',
			headers: { 'content-type': 'application/octet-stream', ...headers },
			body: Uint8Array.from(content),
		})
	}

	private async request(pageId: string, action?: string, init?: RequestInit) {
		const name = encodeURIComponent(`notebook-page:${pageId}`)
		const path = `/internal/documents/${name}${action ? `/${action}` : ''}`
		return this.fetchInternal(path, init, action === 'restore' ? RESTORE_TIMEOUT_MS : CONFIG.ACCESS_CHECK_TIMEOUT_MS)
	}

	private async fetchInternal(path: string, init?: RequestInit, timeout = CONFIG.ACCESS_CHECK_TIMEOUT_MS) {
		const token = CONFIG.COLLAB_INTERNAL_TOKEN
		if (!token) throw this.unavailable()
		const url = new URL(path, CONFIG.COLLAB_SERVICE_URL)
		const headers = new Headers(init?.headers)
		headers.set('authorization', `Bearer ${token}`)
		return fetch(url, {
			...init,
			headers,
			signal: AbortSignal.timeout(timeout),
		}).catch(() => { throw this.unavailable() })
	}

	private async state(response: Response) {
		const state = await response.arrayBuffer().catch(() => { throw this.unavailable() })
		return new Uint8Array(state)
	}

	private unavailable() {
		return new ServiceUnavailableException('Failed to read or update document state')
	}
}
