import { homedir } from 'node:os'
import { isAbsolute, join } from 'node:path'

/** Explicit legacy overrides remain supported; upstream state is never adopted implicitly. */
export function reefHome(home = homedir(), env: NodeJS.ProcessEnv = process.env): string {
	const override = env.REEF_HOME || env.HUMANLAYER_RIPTIDE_HOME
	if (!override) return join(home, '.reef')
	const expanded = override === '~' ? home : override.startsWith('~/') ? join(home, override.slice(2)) : override
	if (!isAbsolute(expanded)) throw new Error('REEF_HOME must be an absolute path')
	return expanded
}
