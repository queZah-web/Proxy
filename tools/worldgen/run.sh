#!/bin/sh
# Generate the ready-made map: plan -> terrain -> offline build -> database -> check.
# Needs: python3 with numpy and Pillow, node, and ./ldbtool (see build_ldbtool.sh).
set -e
cd "$(dirname "$0")"
[ -x ./ldbtool ] || sh build_ldbtool.sh
node plan.mjs
python3 -c "import terrain; terrain.World(terrain.load_plan()).save_for_builders()"
node --max-old-space-size=8000 build.mjs
python3 write.py
python3 verify.py
