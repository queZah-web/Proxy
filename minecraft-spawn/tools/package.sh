#!/usr/bin/env bash
# Builds dist/SpawnBuilder.mcpack and refreshes the preview images.
set -e
cd "$(dirname "$0")/.."
node tools/preview.mjs "${1:-1}" previews
mkdir -p dist && rm -f dist/SpawnBuilder.mcpack
(cd behavior_pack && zip -qr ../dist/SpawnBuilder.mcpack manifest.json scripts)
echo "dist/SpawnBuilder.mcpack ready"
