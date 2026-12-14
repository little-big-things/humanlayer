#!/bin/sh
set -eu

release=cli-v0.40.0-reef.2
case "$(uname -s)" in
  Darwin) os=darwin ;;
  Linux) os=linux ;;
  *) printf '%s\n' 'Use the Windows binary from https://github.com/little-big-things/humanlayer/releases' >&2; exit 1 ;;
esac
case "$(uname -m)" in
  arm64|aarch64) arch=arm64 ;;
  x86_64|amd64) arch=x64 ;;
  *) printf '%s\n' 'This CPU architecture is not supported.' >&2; exit 1 ;;
esac

asset="reef-$os-$arch"
url="https://github.com/little-big-things/humanlayer/releases/download/$release"
destination="${REEF_BIN_DIR:-$HOME/bin}"
mkdir -p "$destination"
staging=$(mktemp -d "$destination/.reef-install.XXXXXX")
trap 'rm -rf "$staging"' EXIT HUP INT TERM
curl -fSL "$url/$asset" -o "$staging/$asset"
curl -fsSL "$url/SHA256SUMS" -o "$staging/SHA256SUMS"
expected=$(awk -v asset="$asset" '$2 == asset {print $1}' "$staging/SHA256SUMS")
if command -v sha256sum >/dev/null 2>&1; then
  actual=$(sha256sum "$staging/$asset" | cut -d ' ' -f 1)
else
  actual=$(shasum -a 256 "$staging/$asset" | cut -d ' ' -f 1)
fi
if [ -z "$expected" ] || [ "$actual" != "$expected" ]; then
  printf '%s\n' 'Checksum verification failed. Your existing Reef installation is unchanged.' >&2
  exit 1
fi
chmod +x "$staging/$asset"
mv -f "$staging/$asset" "$destination/reef"
printf 'Installed Reef to %s/reef\n' "$destination"
printf '%s\n' 'Add export PATH="$HOME/bin:$PATH" to your shell profile, then run reef login.'
