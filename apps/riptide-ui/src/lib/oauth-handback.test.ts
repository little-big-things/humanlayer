import { afterEach, describe, expect, test } from 'vitest'

import {
	captureOAuthBootState,
	consumeOAuthBootState,
	forgetPendingDesktopSignIn,
	getOAuthBootState,
	hasPendingDesktopSignIn,
	rememberPendingDesktopSignIn,
} from './oauth-handback'

const VERIFIER_KEY = 'workos:code-verifier'

afterEach(() => {
	sessionStorage.clear()
	localStorage.clear()
	consumeOAuthBootState()
})

describe('desktop sign-in hand-back', () => {
	test('restores the code verifier when the browser hands back to a restarted app', () => {
		sessionStorage.setItem(VERIFIER_KEY, 'verifier-1')
		rememberPendingDesktopSignIn()

		// The app quits: sessionStorage is gone, localStorage survives.
		sessionStorage.clear()

		captureOAuthBootState('?code=abc')
		expect(sessionStorage.getItem(VERIFIER_KEY)).toBe('verifier-1')
		expect(getOAuthBootState().hadCode).toBe(true)
	})

	test('keeps a verifier that is already in sessionStorage (warm start)', () => {
		sessionStorage.setItem(VERIFIER_KEY, 'verifier-old')
		rememberPendingDesktopSignIn()
		sessionStorage.setItem(VERIFIER_KEY, 'verifier-current')

		captureOAuthBootState('?code=abc')
		expect(sessionStorage.getItem(VERIFIER_KEY)).toBe('verifier-current')
	})

	test('does not restore on a load without a code', () => {
		sessionStorage.setItem(VERIFIER_KEY, 'verifier-1')
		rememberPendingDesktopSignIn()
		sessionStorage.clear()

		captureOAuthBootState('')
		expect(sessionStorage.getItem(VERIFIER_KEY)).toBeNull()
	})

	test('a code HumanLayer did not ask for (invitation) is not a failed sign-in', () => {
		captureOAuthBootState('?code=from-invite')
		expect(getOAuthBootState().hadCode).toBe(false)
	})

	test('a pending sign-in expires after 15 minutes', () => {
		sessionStorage.setItem(VERIFIER_KEY, 'verifier-1')
		const startedAt = 1_000_000
		rememberPendingDesktopSignIn(startedAt)

		expect(hasPendingDesktopSignIn(startedAt + 14 * 60 * 1000)).toBe(true)
		expect(hasPendingDesktopSignIn(startedAt + 16 * 60 * 1000)).toBe(false)
	})

	test('forgetting clears the pending sign-in', () => {
		sessionStorage.setItem(VERIFIER_KEY, 'verifier-1')
		rememberPendingDesktopSignIn()
		forgetPendingDesktopSignIn()
		expect(hasPendingDesktopSignIn()).toBe(false)
	})

	test('records an error hand-back once', () => {
		captureOAuthBootState('?error=access_denied&error_description=Not%20allowed')
		expect(getOAuthBootState()).toEqual({
			hadCode: false,
			error: 'access_denied',
			errorDescription: 'Not allowed',
		})
		consumeOAuthBootState()
		expect(getOAuthBootState().error).toBeNull()
	})
})
