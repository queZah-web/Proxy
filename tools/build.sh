#!/usr/bin/env bash
# Packs starfall/BP and starfall/RP into dist/Starfall.mcaddon (double-click to import).
set -euo pipefail
cd "$(dirname "$0")/.."
python3 tools/gen_textures.py
rm -rf dist/tmp && mkdir -p dist/tmp
cp -r starfall/BP "dist/tmp/Starfall BP"
cp -r starfall/RP "dist/tmp/Starfall RP"
(cd dist/tmp && rm -f ../Starfall.mcaddon && zip -qr ../Starfall.mcaddon "Starfall BP" "Starfall RP")
rm -rf dist/tmp
echo "built dist/Starfall.mcaddon"
