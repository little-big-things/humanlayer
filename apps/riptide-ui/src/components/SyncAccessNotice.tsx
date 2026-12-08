import { Button } from '@humanlayer/ui/components/button'
import { useNavigate, useRouterState } from '@tanstack/react-router'
import { useAuth } from '@workos-inc/authkit-react'
import { AlertTriangle } from 'lucide-react'
import { useState, useSyncExternalStore } from 'react'

import { useSyncInternal } from '@/components/providers/SyncProvider'
import { useBrowserAuth } from '@/hooks/use-browser-auth'
import { useNow } from '@/hooks/useNow'
import { navigateToSettings } from '@/lib/settings-navigation'

/** A 401/403 that a retry with a fresh token clears within this window is not worth showing. */
const REJECTED_GRACE_MS = 3_000
/** How long a sync request, or the first access token, may take before the user is told. */
const NO_ANSWER_MS = 15_000

type Problem = 'rejected' | 'no-token' | 'no-answer' | 'offline'

const COPY: Record<Problem, { title: string; body: string; detail?: string }> = {
	rejected: {
		title: 'Could not load your work',
		body: "HumanLayer's server didn't accept your sign-in. Sign in again to continue.",
		detail: 'The sync server refused the access token.',
	},
	'no-token': {
		title: 'Could not load your work',
		body: 'HumanLayer could not get an access token for your sign-in. Sign in again to continue.',
		detail: 'No access token was available.',
	},
	'no-answer': {
		title: 'Could not load your work',
		body: "HumanLayer's server hasn't answered in 15 seconds. Still retrying.",
	},
	offline: {
		title: 'Could not reach HumanLayer',
		body: 'Check your connection. HumanLayer keeps retrying.',
	},
}

/**
 * Says why signed-in work isn't loading, instead of leaving skeletons and empty columns.
 *
 * Until any data has loaded, a problem replaces the app with a full-screen message, so an empty
 * board is never mistaken for "no tasks". After data has loaded, problems show as a banner and
 * the current screen stays. Offline-after-load is left to `SyncOfflineBanner`.
 */
export function SyncAccessNotice() {
	const { user, organizationId, isLoading } = useAuth()
	const pathname = useRouterState({ select: (s) => s.location.pathname })
	if (isLoading || !user || !organizationId || pathname.startsWith('/auth')) return null
	// Keyed so the waiting clocks restart for each sign-in and organization.
	// On settings pages the full screen would hide the sync diagnostics it links to, so use the banner.
	return <WiredSyncAccessNotice key={`${user.id}:${organizationId}`} bannerOnly={pathname.startsWith('/settings')} />
}

function WiredSyncAccessNotice({ bannerOnly }: { bannerOnly: boolean }) {
	const { tracker, syncAuthReady } = useSyncInternal()
	const { signIn } = useBrowserAuth()
	const navigate = useNavigate()
	const now = useNow()
	const [watchingSince] = useState(() => Date.now())
	const access = useSyncExternalStore(tracker.access.subscribe, tracker.access.getSnapshot)
	const offlineCollections = useSyncExternalStore(
		(callback) => tracker.onOfflineChange(() => callback()),
		() => tracker.getOfflineCollections(),
	)

	const since = (timestamp: number | null) => (timestamp === null ? null : Math.max(timestamp, watchingSince))
	const rejectedSince = since(access.rejectedSince)
	const pendingSince = since(access.oldestPendingSince)

	let problem: Problem | null = null
	if (rejectedSince !== null && now - rejectedSince >= REJECTED_GRACE_MS) problem = 'rejected'
	else if (!syncAuthReady && now - watchingSince >= NO_ANSWER_MS) problem = 'no-token'
	else if (pendingSince !== null && now - pendingSince >= NO_ANSWER_MS) problem = 'no-answer'
	else if (!access.hasLoaded && offlineCollections.length > 0) problem = 'offline'

	if (problem === null) return null
	// Once data has loaded, or where only a banner fits, SyncOfflineBanner already covers offline.
	if (problem === 'offline' && (access.hasLoaded || bannerOnly)) return null

	const copy = COPY[problem]
	const needsSignIn = problem === 'rejected' || problem === 'no-token'
	const handleSignIn = () => void signIn()
	const handleRetry = () => window.location.reload()
	const handleDiagnostics = () => navigateToSettings(navigate, 'sync')

	if (access.hasLoaded || bannerOnly) {
		return (
			<div
				role="alert"
				className="flex items-center justify-between gap-3 px-4 py-2 bg-destructive/10 border-b border-destructive/20 text-destructive text-sm"
			>
				<div className="flex min-w-0 items-center gap-2">
					<AlertTriangle className="h-4 w-4 shrink-0" />
					<span className="min-w-0">
						{copy.title}. {copy.body}
					</span>
				</div>
				<button
					type="button"
					onClick={needsSignIn ? handleSignIn : handleRetry}
					className="shrink-0 underline underline-offset-2 hover:no-underline font-medium"
				>
					{needsSignIn ? 'Sign in again' : 'Retry now'}
				</button>
			</div>
		)
	}

	return (
		<div role="alert" className="fixed inset-0 z-50 flex items-center justify-center bg-background">
			<div className="max-w-md space-y-3 px-4 text-center">
				<p className="font-medium text-destructive">{copy.title}</p>
				<p className="text-sm text-muted-foreground">{copy.body}</p>
				{copy.detail && (
					<p className="mx-auto max-w-full break-words border border-border bg-muted px-2 py-1 font-mono text-xs text-muted-foreground">
						{copy.detail}
					</p>
				)}
				<div className="flex justify-center gap-2">
					{needsSignIn ? (
						<Button variant="secondary" onClick={handleSignIn}>
							Sign in again
						</Button>
					) : (
						<>
							{problem === 'no-answer' && (
								<Button variant="secondary" onClick={handleRetry}>
									Retry now
								</Button>
							)}
							<Button variant="ghost" onClick={handleDiagnostics}>
								View diagnostics
							</Button>
						</>
					)}
				</div>
			</div>
		</div>
	)
}
