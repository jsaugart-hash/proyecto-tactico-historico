#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
export BLENDER_USER_RESOURCES="${BLENDER_USER_RESOURCES:-$PWD/.cloud/blender}"
mkdir -p "$BLENDER_USER_RESOURCES" .cloud/assets apps/client/public/assets
raw=".cloud/assets/diorama.glb"
textured=".cloud/assets/diorama-ktx2.glb"
output="apps/client/public/assets/diorama.glb"
pending="apps/client/public/assets/.diorama.tmp.glb"
trap 'rm -f "$pending"' EXIT
"${BLENDER_BIN:-blender}" --background --factory-startup --threads 2 --python-exit-code 1 \
  --python scripts/blender-smoke-test.py -- "$raw"
ktx_bin="$(scripts/setup-ktx.sh)"
PATH="$ktx_bin:$PATH" node_modules/.bin/gltf-transform etc1s "$raw" "$textured" --quality 192 --jobs 1
node_modules/.bin/gltf-transform meshopt "$textured" "$pending" --level medium
mv "$pending" "$output"
node_modules/.bin/gltf-transform inspect "$output"
