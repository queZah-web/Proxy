#!/usr/bin/env python3
"""Hand-made art pass: replaces the procedural placeholder textures that
gen_textures.py writes with the drawn sprites in tools/art (item icons,
block faces, worn armour, the mutants and the rover model + texture).

Run after gen_textures.py and gen_entities.py."""
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "tools" / "art"))

import armor  # noqa: E402
import blocks  # noqa: E402
import items  # noqa: E402
import mobs  # noqa: E402
import rover  # noqa: E402

RP = ROOT / "packs" / "RP" / "textures"


def main():
    n = 0
    for name, img in {**items.S, **items.ui_items()}.items():
        img.save(RP / "items" / f"belowzero_{name}.png")
        n += 1
    for name, img in blocks.T.items():
        path = RP / "blocks" / f"{name}.png"
        if not path.exists():
            raise SystemExit(f"unknown block texture {name}")
        img.save(path)
        n += 1
    n += len(armor.build())
    n += len(mobs.build())
    rover.build()
    print(f"art: {n} textures + rover model")


if __name__ == "__main__":
    main()
