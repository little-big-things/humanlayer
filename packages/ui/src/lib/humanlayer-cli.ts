const HUMANLAYER_CLI_TARGETS = {
	local: {
		executable: 'reef',
		environmentFlag: '--local',
	},
	dev: {
		executable: 'reef',
		environmentFlag: '--dev',
	},
	beta: {
		executable: 'reef',
		environmentFlag: '--beta',
	},
	prod: {
		executable: 'reef',
		environmentFlag: null,
	},
} as const

export type HumanLayerCliStage = keyof typeof HUMANLAYER_CLI_TARGETS

export function isHumanLayerCliStage(value: unknown): value is HumanLayerCliStage {
	return typeof value === 'string' && Object.hasOwn(HUMANLAYER_CLI_TARGETS, value)
}

export function getHumanLayerCliTarget(stage: HumanLayerCliStage) {
	return HUMANLAYER_CLI_TARGETS[stage]
}

export function getHumanLayerCliInstallCommand(_stage: HumanLayerCliStage): string {
	return 'bash -o pipefail -c \'curl -fsSL https://github.com/little-big-things/humanlayer/releases/download/cli-v0.40.0-reef.2/install-reef.sh | sh\' && export PATH="$HOME/bin:$PATH"'
}

export function getHumanLayerCliNpxCommand(stage: HumanLayerCliStage, args: string): string {
	const target = getHumanLayerCliTarget(stage)
	return [target.executable, target.environmentFlag, args].filter(Boolean).join(' ')
}
