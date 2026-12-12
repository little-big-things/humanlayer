import { Button } from '@humanlayer/ui/components/button'
import { SyncGridAnimation } from '@humanlayer/ui/components/sync-grid-animation'
import { createFileRoute } from '@tanstack/react-router'
import { useSessionStorage } from '@uidotdev/usehooks'
import { useAuth } from '@workos-inc/authkit-react'
import { useEffect, useState } from 'react'

import { useBrowserAuth } from '@/hooks/use-browser-auth'
import { useMountEffect } from '@/hooks/useMountEffect'
import { useNow } from '@/hooks/useNow'
import { captureException } from '@/integrations/sentry/sentry'
import { logger } from '@/lib/logger'
import { consumeOAuthBootState, getOAuthBootState, hasPendingDesktopSignIn } from '@/lib/oauth-handback'

/** After this long without a hand-back from the browser, show a hint. Nothing is cancelled. */
const STILL_WAITING_HINT_MS = 60_000

type SigninError = {
	title: string
	body: string
	detail?: string
	action: string
}

/**
 * What this page load says about the last sign-in attempt. Read from the boot state because
 * AuthKit strips `code` from the URL before this page renders.
 */
function initialSigninError(): SigninError | null {
	const boot = getOAuthBootState()
	if (boot.error) {
		return {
			title: 'Could not sign in',
			body: 'Your browser came back without signing you in. Check which account you used, then try again.',
			detail: boot.errorDescription ? `${boot.error}: ${boot.errorDescription}` : boot.error,
			action: 'Try again',
		}
	}
	if (boot.hadCode) {
		// A code arrived, but AuthKit ended without a user: the code exchange failed.
		return {
			title: 'Could not finish signing in',
			body: 'The browser sign-in worked, but HumanLayer could not complete it. Start sign-in again.',
			detail: 'The sign-in code could not be exchanged.',
			action: 'Sign in again',
		}
	}
	return null
}

/**
 * Clear OAuth params from URL to prevent stale state
 */
function clearOAuthParams() {
	const url = new URL(window.location.href)
	url.searchParams.delete('code')
	url.searchParams.delete('state')
	url.searchParams.delete('error')
	url.searchParams.delete('error_description')
	window.history.replaceState({}, '', url.toString())
}

/**
 * Auto sign-in fires at most once per browsing session. A failed OAuth callback
 * lands back on this page with fresh component state, so component state alone
 * would relaunch the browser on every bounce and loop forever.
 */
const AUTO_SIGN_IN_ATTEMPTED_KEY = 'riptide:auto-sign-in-attempted'

export const Route = createFileRoute('/_app/auth/signin')({
	validateSearch: (
		search,
	): {
		context?: string
		organizationId?: string
	} => ({
		context: typeof search.context === 'string' ? search.context : undefined,
		organizationId: typeof search.organizationId === 'string' ? search.organizationId : undefined,
	}),
	component: SigninPage,
})

function SigninPage() {
	const { signIn, shouldUseSystemBrowser } = useBrowserAuth()
	const { isLoading } = useAuth()
	const signinSearch = Route.useSearch()
	const now = useNow()
	const [isRedirecting, setIsRedirecting] = useState(false)
	const [error, setError] = useState<SigninError | null>(initialSigninError)
	// On desktop, a sign-in started before the app restarted is still waiting for the browser
	// (cold start). Starting a new one would replace the code verifier that hand-back needs.
	const [waitingSince, setWaitingSince] = useState<number | null>(() =>
		shouldUseSystemBrowser && hasPendingDesktopSignIn() ? Date.now() : null,
	)
	const [hasAttemptedAutoSignIn, setHasAttemptedAutoSignIn] = useSessionStorage<boolean | number | undefined>(
		AUTO_SIGN_IN_ATTEMPTED_KEY,
		undefined,
	)
	useMountEffect(() => {
		consumeOAuthBootState()
		// Clear stale OAuth params from the URL on mount if there was an error
		if (error) {
			clearOAuthParams()
		}
	})

	const startSignIn = (reason: 'auto' | 'retry') => {
		const { context, organizationId } = signinSearch
		setIsRedirecting(true)
		setWaitingSince(Date.now())
		logger.info(reason === 'auto' ? '[Signin] Signing in...' : '[Signin] Retrying sign in', {
			context,
			organizationId,
		})
		signIn({ context, organizationId }).catch((err) => {
			logger.error('[Signin] Failed to sign in:', err)
			captureException(err instanceof Error ? err : new Error(String(err)), {
				tags: { action: 'signIn' },
			})
			setError({
				title: 'Could not open sign-in',
				body: shouldUseSystemBrowser
					? 'HumanLayer could not open your browser. Try again.'
					: 'The sign-in page did not load. Check your connection and try again.',
				action: 'Try again',
			})
			setIsRedirecting(false)
			setWaitingSince(null)
		})
	}

	useEffect(() => {
		// Don't auto-redirect if we're already redirecting
		if (isRedirecting || isLoading) return

		// Don't auto-redirect if we've already tried once this session
		if (hasAttemptedAutoSignIn) return

		// Don't auto-redirect if there's an error
		if (error) return

		// Don't start over while a desktop sign-in is still waiting for the browser
		if (waitingSince !== null) return

		// Mark that we've attempted auto sign-in
		setHasAttemptedAutoSignIn(true)
		startSignIn('auto')
	}, [signIn, isRedirecting, hasAttemptedAutoSignIn, setHasAttemptedAutoSignIn, error, isLoading, signinSearch])

	const handleTryAgain = () => {
		setError(null)
		clearOAuthParams()
		startSignIn('retry')
	}

	const stillWaiting = waitingSince !== null && now - waitingSince >= STILL_WAITING_HINT_MS

	return (
		<div className="flex h-screen items-center justify-center bg-background">
			<div className="text-center max-w-md px-4">
				{error ? (
					<div className="space-y-3">
						<p className="font-medium text-destructive">{error.title}</p>
						<p className="text-sm text-muted-foreground">{error.body}</p>
						{error.detail && (
							<p className="mx-auto max-w-full break-words border border-border bg-muted px-2 py-1 font-mono text-xs text-muted-foreground">
								{error.detail}
							</p>
						)}
						<Button variant="secondary" onClick={handleTryAgain}>
							{error.action}
						</Button>
					</div>
				) : shouldUseSystemBrowser ? (
					<>
						<SyncGridAnimation variant="snake" speed={120} className="mx-auto w-8 text-primary" />
						<p className="mt-4">Finish signing in in your browser</p>
						<p className="mt-1 text-sm text-muted-foreground">HumanLayer opens again when you're done.</p>
						<Button variant="secondary" className="mt-4" type="button" onClick={handleTryAgain}>
							Open browser again
						</Button>
						{stillWaiting && (
							<p className="mt-4 border-t border-border pt-3 text-xs text-muted-foreground">
								Signed in but HumanLayer didn't open? Check your browser for a prompt to open
								HumanLayer, or open the browser again to start over.
							</p>
						)}
					</>
				) : (
					<>
						<SyncGridAnimation variant="snake" speed={120} className="mx-auto w-8 text-primary" />
						<p className="mt-4 text-muted-foreground">Redirecting to sign in…</p>
						<Button variant="secondary" className="mt-4" type="button" onClick={handleTryAgain}>
							Try again
						</Button>
					</>
				)}
			</div>
		</div>
	)
}
