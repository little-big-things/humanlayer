# Reef internal preview

Reef is Little Big Things' independently hosted fork of HumanLayer. Use https://reef.littlebigthings.co for the web app and https://reef-admin.littlebigthings.co for administration.

## Install the desktop app

Download `Reef_0.203.0_aarch64.dmg` from the [combined desktop and CLI preview release](https://github.com/little-big-things/humanlayer/releases/tag/cli-v0.40.0-reef.2). This desktop build supports Apple Silicon Macs only.

Open the DMG and drag Reef into Applications. Keep your existing HumanLayer app installed as a fallback. Reef has a separate app identity and does not migrate or delete HumanLayer data.

This is an **unsigned, unnotarized internal preview**, not a public production release. After verifying the download came from our release, use the per-app Open Anyway option in macOS Privacy & Security if macOS blocks it. Never disable Gatekeeper globally. SHA256SUMS on the release verifies download integrity, not Apple signing.

Open Reef and sign in with your invited Little Big Things account. In Settings, confirm this computer is online and check your coding agent under Agent sign-in. Reef account sign-in and agent-provider sign-in are separate. Select a repository and run a small task, then open its artifact and review its changes.

The desktop manages its own local daemon. You do not need a separate CLI daemon for desktop use.

## Optional CLI: macOS and Linux

Download `install-reef.sh` from that same release, then run:

```bash
sh ~/Downloads/install-reef.sh
export PATH="$HOME/bin:$PATH"
reef login
```

The installer selects your architecture, checks SHA256SUMS, and installs `~/bin/reef`. Add the PATH line to your shell profile if you want `reef` available in future terminals. No HumanLayer environment exports are required. Defaults live under `~/.reef`; an explicit `REEF_HOME` override is optional. Remove old `HUMANLAYER_RIPTIDE_HOME` exports from the terminal used for Reef unless you deliberately want that compatibility override.

For a web-only or remote host, keep `reef daemon launch` running in a terminal. Avoid starting an additional daemon when the desktop already manages one.

## Windows CLI

Download `reef-win32-x64.exe` and `SHA256SUMS` from the release. Compare `Get-FileHash .\reef-win32-x64.exe -Algorithm SHA256` against its entry in SHA256SUMS. Rename the binary to `reef.exe`, place it in a directory on your user PATH, and run `reef login`. The shell installer is only for macOS/Linux. Windows is cross-built, not end-to-end verified in this preview.

## Update or roll back

Updates are manual for this preview. Let active tasks finish first.

- Desktop: quit Reef, download the chosen release's DMG, and replace Reef in Applications. Reopen and confirm the host reconnects. Do not delete `~/.reef`.
- CLI: stop any CLI-managed daemon, run the chosen release's installer again, and restart the daemon. To roll back, use the previous release's binary and checksum. A rollback to a build predating Reef state isolation may use different state paths.
- Never run `npm install -g @humanlayer/cli` or `bun add -g @humanlayer/cli` to update Reef. Those install the upstream product, not this fork.

Desktop automatic updates are disabled for this release. The Apple Developer account, signing/notarization, and a signed Reef updater feed are still pending. CLI upstream self-updates are disabled as well.

## Validation status

The desktop builds successfully, desktop sign-in was confirmed, and the initial workflow was reported working by the tester. Native tests, targeted desktop tests, typechecking, and quality checks pass. The full repository suite is not green: plugin startup timeouts occurred under the parallel suite; the affected Claude watch test file passed in isolation. Other CLI platforms are cross-built but not fully tested. Treat this release as an internal preview.

## Troubleshooting

- No host online: open Reef and check its host status; for a CLI-managed host, check the daemon terminal.
- Codex not configured: use Agent sign-in to check and authenticate that provider on the selected host.
- Invalid redirect URI: the production desktop callback must be registered as `reef://oauth/callback` in WorkOS.
- CLI says not logged in: run `reef login`; desktop login does not establish a CLI login session.
- Clone permission denied: check GitHub credentials and the repository URL on the machine running the task.

Staging is https://reef-staging.littlebigthings.co. The CLI uses `reef --beta login` and `reef --beta daemon launch` for staging. Preserve repository-local `.humanlayer` metadata: those paths remain intentional upstream compatibility boundaries.
