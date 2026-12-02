#!/bin/sh
# Build the macOS desktop app (Tauri) against your own servers, unsigned.
# It installs next to the stock HumanLayer app: own name, bundle ID and URL scheme.
#
# Required env:
#   BASE, DOMAIN          hostname prefix and domain, e.g. "humanlayer" and "example.com"
#   WORKOS_CLIENT_ID      the WorkOS client ID for that environment
# Optional env:
#   APP_NAME              default "HumanLayer Selfhost"
#   BUNDLE_ID             default "com.example.humanlayer.selfhost"
#   DEEP_LINK_SCHEME      default "humanlayer-selfhost"; register <scheme>://oauth/callback in WorkOS
#   CHANNEL               prod (default) or beta; picks the daemon's session file and log names
#
# Needs Bun, Rust and Xcode command line tools. Output: apps/riptide-native/target/release/bundle.
set -eu
ROOT=$(cd "$(dirname "$0")/.." && pwd)
: "${BASE:?}" "${DOMAIN:?}" "${WORKOS_CLIENT_ID:?}"
APP_NAME=${APP_NAME:-HumanLayer Selfhost}
BUNDLE_ID=${BUNDLE_ID:-com.example.humanlayer.selfhost}
DEEP_LINK_SCHEME=${DEEP_LINK_SCHEME:-humanlayer-selfhost}
CHANNEL=${CHANNEL:-prod}
API="https://$BASE-api.$DOMAIN"; SYNC="https://$BASE-sync.$DOMAIN"
ADMIN="https://$BASE-admin.$DOMAIN"; APP="https://$BASE.$DOMAIN"

echo "[build-desktop] building web UI"
(cd "$ROOT/apps/riptide-ui" && NODE_ENV=production NODE_OPTIONS=--max-old-space-size=8192 \
	VITE_PUBLIC_RIPTIDE_API_ORIGIN="$API" VITE_PUBLIC_SYNC_ORIGIN="$SYNC" \
	VITE_PUBLIC_APP_ORIGIN="$APP" VITE_PUBLIC_CLOUD_ORIGIN="$ADMIN" \
	VITE_PUBLIC_WORKOS_CLIENT_ID="$WORKOS_CLIENT_ID" \
	VITE_PUBLIC_DEEP_LINK_SCHEME="$DEEP_LINK_SCHEME" \
	VITE_PUBLIC_BILLING_ENFORCEMENT_ENABLED=false \
	VITE_PUBLIC_BUILD_TYPE="$CHANNEL" VITE_PUBLIC_REMOTE_DAEMON_BUILD_TYPE="$CHANNEL" \
	VITE_PUBLIC_ENVIRONMENT="$CHANNEL" \
	VITE_PUBLIC_BUILD_VERSION="$(git -C "$ROOT" rev-parse --short HEAD)" \
	bunx vite build)

echo "[build-desktop] building daemon"
(cd "$ROOT/apps/riptide-daemon" && BUILD_TYPE="$CHANNEL" \
	RIPTIDE_DAEMON_API_ORIGIN="$API" RIPTIDE_DAEMON_SYNC_ORIGIN="$SYNC" \
	RIPTIDE_DAEMON_CLOUD_ORIGIN="$ADMIN" RIPTIDE_DAEMON_APP_ORIGIN="$APP" \
	bun run build)
mkdir -p "$ROOT/apps/riptide-native/bin"
cp "$ROOT/apps/riptide-daemon/dist/daemon" "$ROOT/apps/riptide-native/bin/riptided"

CONF=$(mktemp -t tauri-selfhost).json
cat > "$CONF" <<JSON
{
  "productName": "$APP_NAME",
  "identifier": "$BUNDLE_ID",
  "build": { "beforeBuildCommand": "" },
  "bundle": { "createUpdaterArtifacts": false, "targets": ["app", "dmg"] },
  "app": { "windows": [ { "label": "main", "title": "$APP_NAME", "width": 1440, "height": 900, "center": true,
    "minWidth": 800, "minHeight": 600, "zoomHotkeysEnabled": true, "titleBarStyle": "Overlay",
    "transparent": true, "hiddenTitle": true, "dragDropEnabled": true } ] },
  "plugins": {
    "deep-link": { "desktop": { "schemes": ["$DEEP_LINK_SCHEME"] } },
    "updater": { "endpoints": ["$APP/desktop-updates/{{target}}-{{arch}}/{{current_version}}"] }
  }
}
JSON
echo "[build-desktop] building app"
(cd "$ROOT/apps/riptide-native" && BUILD_TYPE="$CHANNEL" bun run tauri build --config "$CONF")
rm -f "$CONF"
echo "[build-desktop] done: $ROOT/apps/riptide-native/target/release/bundle"
