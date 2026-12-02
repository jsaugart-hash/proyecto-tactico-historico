#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
expected_node="$(cat .nvmrc)"
expected_npm="$(node -p "require('./package.json').engines.npm")"
test "$(node -p 'process.versions.node')" = "$expected_node" || { echo "Se requiere Node.js $expected_node" >&2; exit 1; }
test "$(npm --version)" = "$expected_npm" || { echo "Se requiere npm $expected_npm" >&2; exit 1; }
"${BLENDER_BIN:-blender}" --version
npm ci --cache "${NPM_CONFIG_CACHE:-$PWD/.cloud/npm}"
if [[ -n "${PLAYWRIGHT_CHROMIUM_EXECUTABLE:-}" ]]; then
  "$PLAYWRIGHT_CHROMIUM_EXECUTABLE" --version
else
  PLAYWRIGHT_BROWSERS_PATH="$PWD/.cloud/ms-playwright" npx playwright install chromium
fi
npm run assets
