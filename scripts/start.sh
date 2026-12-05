#!/bin/sh
set -eu

PLUGIN_ROOT="${1:?missing PLUGIN_ROOT}"
PLUGIN_DATA="${2:?missing PLUGIN_DATA}"

BIN="$PLUGIN_ROOT/bin/git-clone-server"

if [ ! -x "$BIN" ]; then
  OS=$(uname -s | tr '[:upper:]' '[:lower:]')
  ARCH=$(uname -m)
  case "$ARCH" in
    x86_64|amd64) ARCH="amd64" ;;
    aarch64|arm64) ARCH="arm64" ;;
  esac

  URL="https://github.com/namejiahui/agy-git-clone/releases/latest/download/git-clone-server-${OS}-${ARCH}"
  mkdir -p "$PLUGIN_ROOT/bin"
  TMP="$BIN.tmp.$$"
  trap 'rm -f "$TMP"' EXIT INT TERM

  if command -v curl >/dev/null 2>&1; then
    curl -fsSL "$URL" -o "$TMP"
  elif command -v wget >/dev/null 2>&1; then
    wget -qO "$TMP" "$URL"
  else
    echo "error: curl or wget is required to download git-clone-server" >&2
    exit 1
  fi

  chmod +x "$TMP"
  mv -f "$TMP" "$BIN"
fi

exec "$BIN" --data_dir="$PLUGIN_DATA"
