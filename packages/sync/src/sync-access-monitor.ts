/**
 * What the sync layer knows about whether the signed-in user can actually load data.
 *
 * The health tracker only counts transport failures (5XX, network errors). The failures most
 * likely to strand a user on a loading screen are different: the sync server rejecting the
 * token (401/403) or a request that never answers. Those are retried silently, so this monitor
 * records them for the UI to surface.
 */
export type SyncAccessSnapshot = {
	/** True once any sync load (Electric or query-backed) has succeeded since the page loaded. Never resets. */
	readonly hasLoaded: boolean
	/** When the server started rejecting the token (401/403), or null. Cleared by any success. */
	readonly rejectedSince: number | null
	/** Start time of the oldest non-live sync request still waiting for an answer, or null. */
	readonly oldestPendingSince: number | null
}

type Listener = () => void

const INITIAL_SNAPSHOT: SyncAccessSnapshot = {
	hasLoaded: false,
	rejectedSince: null,
	oldestPendingSince: null,
}

export class SyncAccessMonitor {
	private snapshot: SyncAccessSnapshot = INITIAL_SNAPSHOT
	private readonly pending = new Map<number, number>()
	private nextRequestId = 0
	private readonly listeners = new Set<Listener>()
	private readonly now: () => number

	constructor(opts: { now?: () => number } = {}) {
		this.now = opts.now ?? Date.now
	}

	/** Record the start of a request that should answer promptly. Returns an id for `requestFinished`. */
	requestStarted(): number {
		const id = this.nextRequestId++
		this.pending.set(id, this.now())
		this.update({ oldestPendingSince: this.oldestPending() })
		return id
	}

	requestFinished(id: number): void {
		if (!this.pending.delete(id)) return
		this.update({ oldestPendingSince: this.oldestPending() })
	}

	recordSuccess(): void {
		this.update({ hasLoaded: true, rejectedSince: null })
	}

	recordRejected(): void {
		if (this.snapshot.rejectedSince !== null) return
		this.update({ rejectedSince: this.now() })
	}

	getSnapshot = (): SyncAccessSnapshot => this.snapshot

	subscribe = (listener: Listener): (() => void) => {
		this.listeners.add(listener)
		return () => {
			this.listeners.delete(listener)
		}
	}

	private oldestPending(): number | null {
		let oldest: number | null = null
		for (const startedAt of this.pending.values()) {
			if (oldest === null || startedAt < oldest) oldest = startedAt
		}
		return oldest
	}

	private update(patch: Partial<SyncAccessSnapshot>): void {
		const next = { ...this.snapshot, ...patch }
		if (
			next.hasLoaded === this.snapshot.hasLoaded &&
			next.rejectedSince === this.snapshot.rejectedSince &&
			next.oldestPendingSince === this.snapshot.oldestPendingSince
		) {
			return
		}
		this.snapshot = next
		for (const listener of this.listeners) listener()
	}
}
