import { describe, expect, test } from 'vitest'

import {
	getHumanLayerCliInstallCommand,
	getHumanLayerCliNpxCommand,
	getHumanLayerCliTarget,
	isHumanLayerCliStage,
} from './humanlayer-cli'

describe('Reef CLI targets', () => {
	test.each([
		['prod', 'reef', null],
		['beta', 'reef', '--beta'],
		['dev', 'reef', '--dev'],
		['local', 'reef', '--local'],
	] as const)('maps %s to its executable and environment flag', (stage, executable, flag) => {
		expect(getHumanLayerCliTarget(stage)).toEqual({ executable, environmentFlag: flag })
	})

	test('installs the fork and preserves the requested environment', () => {
		expect(getHumanLayerCliInstallCommand('beta')).toBe('bash -o pipefail -c \'curl -fsSL https://github.com/little-big-things/humanlayer/releases/download/cli-v0.40.0-reef.2/install-reef.sh | sh\' && export PATH="$HOME/bin:$PATH"')
		expect(getHumanLayerCliNpxCommand('dev', 'agents auth')).toBe('reef --dev agents auth')
	})

	test('recognizes only supported stages', () => {
		expect(isHumanLayerCliStage('prod')).toBe(true)
		expect(isHumanLayerCliStage('preview')).toBe(false)
		expect(isHumanLayerCliStage(undefined)).toBe(false)
	})
})
