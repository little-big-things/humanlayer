import type { CollectionHealthTracker } from './health-tracker.ts'

/** Minimal logger interface — avoids coupling to @humanlayer/logger transports. */
interface FetchLogger {
	warn(...args: unknown[]): void
}

/**
 * Wraps the global `fetch` function to automatically record Electric SQL health
 * events on the provided `CollectionHealthTracker`.
 *
 * - HTTP 5XX responses → recordElectricError (counts toward failover threshold)
 * - HTTP 2XX responses → recordElectricSuccess (counts toward recovery threshold)
 * - HTTP 401/403 → tracker.access.recordRejected (not an Electric failure, but the user must be told)
 * - Other status codes (1XX, 3XX, 4XX) → ignored (not Electric failures)
 * - Non-live requests are tracked as pending on tracker.access until they answer
 * - Network errors (fetch threw a TypeError) → recordElectricError
 *
 * A single recorded error does not failover on its own: Electric wraps this fetch in an
 * infinite-backoff retry loop, so individual attempts fail and recover constantly. The
 * tracker only degrades after DEGRADE_ERROR_THRESHOLD consecutive errors (a sustained
 * outage), and any success resets the streak — so a transient drop that Electric retries
 * and recovers within a second never flaps the collection to query mode (CORE-1326).
 *
 * Intended to be passed as `fetchClient` in Electric collection `shapeOptions`.
 *
 * @param tracker - The CollectionHealthTracker to record events on
 * @param collectionName - The collection name used for tracker event recording
 * @param logger - Optional logger for diagnostic output
 * @returns A fetch-compatible function
 */
export function createTrackedFetchClient(
	tracker: CollectionHealthTracker,
	collectionName: string,
	logger?: FetchLogger,
): (input: Request | string | URL, init?: RequestInit) => Promise<Response> {
	return async (input: Request | string | URL, init?: RequestInit): Promise<Response> => {
		// Live long-polls hold the connection open by design, so only other requests count as stalled.
		const requestId = isLiveRequest(input) ? null : tracker.access.requestStarted()
		try {
			const response = await fetch(input, init)

			if (response.status >= 500) {
				logger?.warn({ status: response.status, collectionName }, 'Electric fetch 5XX')
				tracker.recordElectricError(collectionName)
			} else if (response.status === 401 || response.status === 403) {
				// Auth failures do not degrade the collection (query mode would be rejected too),
				// but the user needs to know the server is refusing their sign-in.
				tracker.access.recordRejected()
			} else if (response.ok) {
				tracker.recordElectricSuccess(collectionName)
				tracker.access.recordSuccess()
			}

			return response
		} catch (err) {
			// Only treat real network errors as Electric failures. fetch() throws
			// TypeError for genuine network issues (DNS failure, connection refused).
			// Everything else — AbortError, raw strings thrown by Electric's internal
			// fetch wrappers during abort/reconnection cycles — should be ignored.
			if (err instanceof TypeError) {
				logger?.warn({ collectionName, error: (err as Error).message }, 'Electric fetch network error')
				tracker.recordElectricError(collectionName)
			}

			throw err
		} finally {
			if (requestId !== null) tracker.access.requestFinished(requestId)
		}
	}
}

function isLiveRequest(input: Request | string | URL): boolean {
	const href = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
	try {
		return new URL(href, 'http://localhost').searchParams.get('live') === 'true'
	} catch {
		return false
	}
}
