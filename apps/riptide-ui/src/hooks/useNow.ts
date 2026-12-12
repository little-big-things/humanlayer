import { useState } from 'react'

import { useMountEffect } from '@/hooks/useMountEffect'

/** Current time in ms, re-rendering every `intervalMs`. For "still waiting after N seconds" states. */
export function useNow(intervalMs = 1_000): number {
	const [now, setNow] = useState(() => Date.now())
	useMountEffect(() => {
		const id = window.setInterval(() => setNow(Date.now()), intervalMs)
		return () => window.clearInterval(id)
	})
	return now
}
