#!/usr/bin/env python3
"""Package BELOW ZERO: dist/BelowZero.mcaddon (the add-on) and
dist/BelowZero_World.mcworld (a ready world with both packs enabled).

Usage: python3 tools/build.py
"""
import json
import zipfile
from pathlib import Path

from world import write_world

ROOT = Path(__file__).resolve().parent.parent
PACKS = {"BelowZero_BP": ROOT / "packs" / "BP", "BelowZero_RP": ROOT / "packs" / "RP"}


def check_json(folder):
    for f in folder.rglob("*.json"):
        json.loads(f.read_text(encoding="utf-8"))


def main():
    dist = ROOT / "dist"
    dist.mkdir(exist_ok=True)
    version = json.loads((PACKS["BelowZero_BP"] / "manifest.json").read_text())["header"]["version"]
    out = dist / "BelowZero.mcaddon"
    with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as z:
        for name, folder in PACKS.items():
            check_json(folder)
            for f in sorted(folder.rglob("*")):
                if f.is_file():
                    z.write(f, f"{name}/{f.relative_to(folder).as_posix()}")
    print(f"built {out.relative_to(ROOT)} (v{'.'.join(map(str, version))})")
    manifests = {n: json.loads((f / "manifest.json").read_text()) for n, f in PACKS.items()}
    world = dist / "BelowZero_World.mcworld"
    write_world(world, PACKS, manifests)
    print(f"built {world.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
