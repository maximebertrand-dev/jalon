#!/bin/sh
# Jalon quickstart for Linux and macOS.
#   curl -fsSL https://raw.githubusercontent.com/maximebertrand-dev/jalon/main/scripts/install.sh | sh
# Optional: export GITHUB_TOKEN=<token> to avoid GitHub API rate limits.
# Extra arguments are passed to jalon-setup:  ... | sh -s -- --port 8080 --demo
set -eu

REPO="maximebertrand-dev/jalon"
BIN_DIR="${JALON_BIN_DIR:-$HOME/.local/bin}"

case "$(uname -s)" in
  Linux) os=linux ;;
  Darwin) os=macos ;;
  *) echo "Unsupported OS: $(uname -s). On Windows use install.ps1." >&2; exit 1 ;;
esac
case "$(uname -m)" in
  x86_64 | amd64) arch=x64 ;;
  arm64 | aarch64) arch=arm64 ;;
  *) echo "Unsupported architecture: $(uname -m)" >&2; exit 1 ;;
esac
asset="jalon-setup-$os-$arch"

auth=""
[ -n "${GITHUB_TOKEN:-}" ] && auth="Authorization: Bearer $GITHUB_TOKEN"

echo "→ Looking for the latest Jalon release ($asset)…"
api="https://api.github.com/repos/$REPO/releases/latest"
release=$(curl -fsSL ${auth:+-H "$auth"} "$api") || {
  echo "Could not reach $api. You may be rate limited: export GITHUB_TOKEN and retry." >&2
  exit 1
}
asset_url=$(printf '%s' "$release" | tr ',' '\n' | grep -A3 "\"name\": *\"$asset\"" | grep '"url"' | head -1 | sed 's/.*"url": *"\([^"]*\)".*/\1/')
if [ -z "$asset_url" ]; then
  echo "No $asset binary in the latest release. Available builds: see https://github.com/$REPO/releases" >&2
  exit 1
fi

mkdir -p "$BIN_DIR"
echo "→ Downloading to $BIN_DIR/jalon-setup"
curl -fsSL ${auth:+-H "$auth"} -H "Accept: application/octet-stream" -o "$BIN_DIR/jalon-setup" "$asset_url"
chmod +x "$BIN_DIR/jalon-setup"
# Downloaded binaries are quarantined on macOS; this one is ad-hoc signed by our CI.
[ "$os" = macos ] && xattr -d com.apple.quarantine "$BIN_DIR/jalon-setup" 2>/dev/null || true

case ":$PATH:" in
  *":$BIN_DIR:"*) ;;
  *) echo "  (add $BIN_DIR to your PATH to run 'jalon-setup' later)" ;;
esac

# Re-attach stdin to the terminal so the assistant can ask questions when piped from curl.
if [ -t 1 ] && [ -e /dev/tty ]; then
  exec "$BIN_DIR/jalon-setup" "$@" </dev/tty
else
  exec "$BIN_DIR/jalon-setup" "$@"
fi
