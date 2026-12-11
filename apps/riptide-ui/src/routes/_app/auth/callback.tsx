import { createFileRoute, redirect } from '@tanstack/react-router'

/**
 * Landing page for sign-ins that HumanLayer did not start, such as accepting an invitation email.
 *
 * Those flows return to the WorkOS environment's default redirect URI (`/auth/callback`) with a
 * code but no PKCE verifier, so the code cannot be exchanged. The invite is already accepted and
 * the browser already holds a WorkOS session, so a fresh sign-in completes without a prompt.
 */
export const Route = createFileRoute('/_app/auth/callback')({
	beforeLoad: () => {
		throw redirect({ to: '/auth/signin', replace: true })
	},
})
