#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
export BLENDER_USER_RESOURCES="${BLENDER_USER_RESOURCES:-$PWD/.cloud/blender}"
raw="$PWD/.cloud/e01a"
public="$PWD/apps/client/public/e01a"
library="$PWD/assets/library/e01a"
mkdir -p "$BLENDER_USER_RESOURCES" "$raw" "$public" "$library"
export PATH="$(scripts/setup-ktx.sh):$PATH"
"${BLENDER_BIN:-blender}" --background --factory-startup --threads 4 --python-exit-code 1 \
  --python scripts/e01a/export.py -- "$raw"
tool="$PWD/node_modules/.bin/gltf-transform"
for entry in aldea arquitectura aberturas cubiertas mobiliario terreno vegetacion personaje; do
  "$tool" etc1s "$raw/$entry.glb" "$raw/$entry-ktx2.glb" --quality 192 --jobs 1
  case "$entry" in
    aldea|personaje|vegetacion) destination="$public" ;;
    *) destination="$library" ;;
  esac
  "$tool" meshopt "$raw/$entry-ktx2.glb" "$destination/$entry.glb" --level medium
done
"$tool" weld "$raw/colision.glb" "$raw/colision-weld.glb"
"$tool" meshopt "$raw/colision-weld.glb" "$public/colision.glb" --level medium
cp "$raw/escena.json" "$public/escena.json"
cp "$raw/Barranco.blend" assets/source/e01a/Barranco.blend
