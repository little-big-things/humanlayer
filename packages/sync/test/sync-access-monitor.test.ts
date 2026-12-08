import { describe, expect, test, vi } from 'vitest'

import { CollectionHealthTracker } from '../src/health-tracker.ts'
import { SyncAccessMonitor } from '../src/sync-access-monitor.ts'
import { createTrackedFetchClient } from '../src/tracked-fetch.ts'

function clock(start = 1_000) {
	let now = start
	return {
		now: () => now,
		advance: (ms: number) => {
			now += ms
		},
	}
}

describe('SyncAccessMonitor', () => {
	test('starts empty', () => {
		const monitor = new SyncAccessMonitor()
		expect(monitor.getSnapshot()).toEqual({
			hasLoaded: false,
			rejectedSince: null,
			oldestPendingSince: null,
		})
	})

	test('keeps the first rejection time until a success clears it', () => {
		const time = clock()
		const monitor = new SyncAccessMonitor({ now: time.now })
		monitor.recordRejected()
		time.advance(500)
		monitor.recordRejected()
		expect(monitor.getSnapshot().rejectedSince).toBe(1_000)

		monitor.recordSuccess()
		expect(monitor.getSnapshot().rejectedSince).toBeNull()
		expect(monitor.getSnapshot().hasLoaded).toBe(true)
	})

	test('reports the oldest request still pending', () => {
		const time = clock()
		const monitor = new SyncAccessMonitor({ now: time.now })
		const first = monitor.requestStarted()
		time.advance(100)
		const second = monitor.requestStarted()
		expect(monitor.getSnapshot().oldestPendingSince).toBe(1_000)

		monitor.requestFinished(first)
		expect(monitor.getSnapshot().oldestPendingSince).toBe(1_100)

		monitor.requestFinished(second)
		expect(monitor.getSnapshot().oldestPendingSince).toBeNull()
	})

	test('notifies subscribers only when the snapshot changes', () => {
		const monitor = new SyncAccessMonitor()
		const listener = vi.fn()
		const unsubscribe = monitor.subscribe(listener)

		monitor.recordRejected()
		monitor.recordRejected()
		expect(listener).toHaveBeenCalledTimes(1)

		unsubscribe()
		monitor.recordSuccess()
		expect(listener).toHaveBeenCalledTimes(1)
	})
})

describe('createTrackedFetchClient access tracking', () => {
	async function withFetch<T>(impl: typeof fetch, run: () => Promise<T>): Promise<T> {
		const originalFetch = globalThis.fetch
		globalThis.fetch = impl
		try {
			return await run()
		} finally {
			globalThis.fetch = originalFetch
		}
	}

	test.each([401, 403])('records %i as a rejected sign-in without degrading the collection', async (status) => {
		const tracker = new CollectionHealthTracker({ collections: ['sessions'], errorThreshold: 1 })
		const trackedFetch = createTrackedFetchClient(tracker, 'sessions')

		await withFetch((async () => new Response(null, { status })) as typeof fetch, () =>
			trackedFetch('https://sync.example.com/v3/sessions'),
		)

		expect(tracker.access.getSnapshot().rejectedSince).not.toBeNull()
		expect(tracker.getMode('sessions')).toBe('electric')
	})

	test('records a success and marks data as loaded', async () => {
		const tracker = new CollectionHealthTracker({ collections: ['sessions'] })
		tracker.access.recordRejected()
		const trackedFetch = createTrackedFetchClient(tracker, 'sessions')

		await withFetch((async () => new Response('[]', { status: 200 })) as typeof fetch, () =>
			trackedFetch('https://sync.example.com/v3/sessions'),
		)

		expect(tracker.access.getSnapshot()).toMatchObject({ hasLoaded: true, rejectedSince: null })
	})

	test('tracks a non-live request as pending until it answers', async () => {
		const tracker = new CollectionHealthTracker({ collections: ['sessions'] })
		const trackedFetch = createTrackedFetchClient(tracker, 'sessions')
		let answer: (response: Response) => void = () => {}
		const pendingFetch = (() => new Promise<Response>((resolve) => (answer = resolve))) as typeof fetch

		await withFetch(pendingFetch, async () => {
			const request = trackedFetch('https://sync.example.com/v3/sessions?offset=-1')
			expect(tracker.access.getSnapshot().oldestPendingSince).not.toBeNull()
			answer(new Response('[]', { status: 200 }))
			await request
		})

		expect(tracker.access.getSnapshot().oldestPendingSince).toBeNull()
	})

	test('does not track live long-polls as pending', async () => {
		const tracker = new CollectionHealthTracker({ collections: ['sessions'] })
		const trackedFetch = createTrackedFetchClient(tracker, 'sessions')
		let answer: (response: Response) => void = () => {}
		const pendingFetch = (() => new Promise<Response>((resolve) => (answer = resolve))) as typeof fetch

		await withFetch(pendingFetch, async () => {
			const request = trackedFetch('https://sync.example.com/v3/sessions?live=true&offset=0_0')
			expect(tracker.access.getSnapshot().oldestPendingSince).toBeNull()
			answer(new Response('[]', { status: 200 }))
			await request
		})
	})

	test('clears a pending request when the fetch throws', async () => {
		const tracker = new CollectionHealthTracker({ collections: ['sessions'] })
		const trackedFetch = createTrackedFetchClient(tracker, 'sessions')

		await withFetch(
			(async () => {
				throw new TypeError('Failed to fetch')
			}) as typeof fetch,
			() => trackedFetch('https://sync.example.com/v3/sessions').catch(() => undefined),
		)

		expect(tracker.access.getSnapshot().oldestPendingSince).toBeNull()
	})
})
