#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PLUGIN_DIR="${HOME}/.gemini/config/plugins/git-clone"

echo "[1/3] Building frontend bundle with pnpm + Vite..."
pnpm --dir "${ROOT_DIR}/web" build

echo "[2/3] Building Go MCP server..."
mkdir -p "${ROOT_DIR}/bin"
(cd "${ROOT_DIR}" && go build -o "${ROOT_DIR}/bin/git-clone-server" .)

if [[ "${1:-}" == "--install" ]]; then
  echo "[3/3] Installing plugin to ${PLUGIN_DIR}..."
  mkdir -p "${PLUGIN_DIR}/bin" "${PLUGIN_DIR}/assets"
  cp "${ROOT_DIR}/plugin.json" "${PLUGIN_DIR}/plugin.json"
  cp "${ROOT_DIR}/mcp_config.json" "${PLUGIN_DIR}/mcp_config.json"
  cp "${ROOT_DIR}/assets/logo.svg" "${PLUGIN_DIR}/assets/logo.svg"
  cp "${ROOT_DIR}/bin/git-clone-server" "${PLUGIN_DIR}/bin/git-clone-server.tmp"
  chmod +x "${PLUGIN_DIR}/bin/git-clone-server.tmp"
  mv -f "${PLUGIN_DIR}/bin/git-clone-server.tmp" "${PLUGIN_DIR}/bin/git-clone-server"
  echo "Installed to ${PLUGIN_DIR}"
else
  echo "[3/3] Skipping install (run './build.sh --install' to deploy to ${PLUGIN_DIR})"
fi
