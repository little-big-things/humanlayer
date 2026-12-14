import * as Effect from 'effect/Effect'
import * as Layer from 'effect/Layer'

import { HumanLayerCli } from './humanlayer-cli.service'

export const makeHumanLayerCliLive = (_options: { readonly updateEnabled: boolean }) =>
	Layer.succeed(
		HumanLayerCli,
		HumanLayerCli.of({
			// Preserve the desktop RPC contract without installing the upstream npm CLI.
			updateToLatest: Effect.logDebug('Reef CLI updates are installed from the Reef release page'),
		}),
	)
