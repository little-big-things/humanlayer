import { Button } from '@humanlayer/ui/components/button'
import { SyncGridAnimation } from '@humanlayer/ui/components/sync-grid-animation'
import { createFileRoute, Link, Navigate } from '@tanstack/react-router'
import { useAuth } from '@workos-inc/authkit-react'

/**
 * Where the desktop app lands when the browser hands sign-in back (`<scheme>://oauth/callback`).
 * AuthKit exchanges the code while `isLoading` is true. Signed in: go to the app. Not signed in:
 * the exchange failed, so go to the sign-in page, which explains why from the OAuth boot state.
 */
export const Route = createFileRoute('/callback')({
	component: RouteComponent,
})

function RouteComponent() {
	const { user, isLoading } = useAuth()
	if (!isLoading) return user ? <Navigate to="/sessions" replace /> : <Navigate to="/auth/signin" replace />
	return (
		<div className="flex h-screen items-center justify-center bg-background">
			<div className="text-center max-w-md px-4">
				<SyncGridAnimation variant="snake" speed={120} className="mx-auto w-8 text-primary" />
				<p className="mt-4 text-muted-foreground">Signing in…</p>
				{/* If WorkOS never answers, loading never ends; this is the way out. */}
				<Button variant="secondary" className="mt-4" asChild>
					<Link to="/auth/signin" replace>
						Try again
					</Link>
				</Button>
			</div>
		</div>
	)
}
