/**
 * Desktop sign-in hand-back support.
 *
 * On desktop, sign-in happens in the system browser, which hands back to the app through a
 * `<scheme>://oauth/callback?code=…` deep link. AuthKit keeps the PKCE code verifier for that
 * exchange in sessionStorage, which the web view loses when the app quits. If the browser hands
 * back to a freshly started app (cold start), the exchange would fail.
 *
 * So before opening the browser we copy the verifier into localStorage, and at boot we put it
 * back into sessionStorage when a callback arrives without one. This module also records, at
 * boot, whether this page load is an OAuth hand-back, because AuthKit strips the `code` from
 * the URL as soon as it handles it.
 */

/** AuthKit's sessionStorage key for the PKCE code verifier (`@workos-inc/authkit-js` storageKeys.codeVerifier). */
const AUTHKIT_CODE_VERIFIER_KEY = 'workos:code-verifier'
const PENDING_SIGN_IN_KEY = 'riptide:pending-desktop-sign-in'
/** How long a started sign-in can wait for the browser to hand back. */
const PENDING_SIGN_IN_TTL_MS = 15 * 60 * 1000

type PendingSignIn = { codeVerifier: string; startedAt: number }

function readPendingSignIn(now = Date.now()): PendingSignIn | null {
	try {
		const raw = localStorage.getItem(PENDING_SIGN_IN_KEY)
		if (!raw) return null
		const parsed = JSON.parse(raw) as Partial<PendingSignIn>
		if (typeof parsed.codeVerifier !== 'string' || typeof parsed.startedAt !== 'number') return null
		if (now - parsed.startedAt > PENDING_SIGN_IN_TTL_MS) {
			localStorage.removeItem(PENDING_SIGN_IN_KEY)
			return null
		}
		return { codeVerifier: parsed.codeVerifier, startedAt: parsed.startedAt }
	} catch {
		return null
	}
}

/** Call right after AuthKit generated a sign-in URL, before opening the system browser. */
export function rememberPendingDesktopSignIn(now = Date.now()): void {
	try {
		const codeVerifier = sessionStorage.getItem(AUTHKIT_CODE_VERIFIER_KEY)
		if (!codeVerifier) return
		localStorage.setItem(PENDING_SIGN_IN_KEY, JSON.stringify({ codeVerifier, startedAt: now }))
	} catch {
		// Storage can be unavailable; the warm-start hand-back still works without this.
	}
}

export function forgetPendingDesktopSignIn(): void {
	try {
		localStorage.removeItem(PENDING_SIGN_IN_KEY)
	} catch {
		// ignore
	}
}

/** True when a desktop sign-in was started recently and the browser has not handed back yet. */
export function hasPendingDesktopSignIn(now = Date.now()): boolean {
	return readPendingSignIn(now) !== null
}

export type OAuthBootState = {
	/** This page load is a hand-back carrying an authorization code. */
	hadCode: boolean
	/** The hand-back carried an error instead of a code. */
	error: string | null
	errorDescription: string | null
}

let bootState: OAuthBootState = { hadCode: false, error: null, errorDescription: null }

/**
 * Must run before AuthKit initializes (top of main.tsx): records whether this load is an OAuth
 * hand-back, and restores a cold-start code verifier so AuthKit can finish the exchange.
 */
export function captureOAuthBootState(search = window.location.search): OAuthBootState {
	const params = new URLSearchParams(search)
	let hadCode = false
	if (params.has('code')) {
		try {
			if (!sessionStorage.getItem(AUTHKIT_CODE_VERIFIER_KEY)) {
				const pending = readPendingSignIn()
				if (pending) sessionStorage.setItem(AUTHKIT_CODE_VERIFIER_KEY, pending.codeVerifier)
			}
			// A code without a verifier is one HumanLayer did not ask for (for example, from
			// accepting an invitation). AuthKit cannot exchange it, and that is not a failed
			// sign-in, so the sign-in page starts a fresh one instead of showing an error.
			hadCode = sessionStorage.getItem(AUTHKIT_CODE_VERIFIER_KEY) !== null
		} catch {
			hadCode = true
		}
	}
	bootState = {
		hadCode,
		error: params.get('error'),
		errorDescription: params.get('error_description'),
	}
	return bootState
}

export function getOAuthBootState(): OAuthBootState {
	return bootState
}

/** Once a screen has shown the outcome of this load's hand-back, later visits start clean. */
export function consumeOAuthBootState(): OAuthBootState {
	const state = bootState
	bootState = { hadCode: false, error: null, errorDescription: null }
	return state
}
