#!/usr/bin/env python3
"""pack.py <finished BDS world folder>: writes dist/Nations.mcworld with the current packs inside.

1. New BDS world (seed 11018) with only tools/world/belt as behavior pack: it loads the natural land round the
   nations until the log says "DONE". Stop it, then  node tools/world/terrain.mjs <world>/db  writes the green land.
2. Swap the pack for addon/nations_bp + nations_rp and run BDS until the log says "[nations] world ready"; stop it.
   cd tools/world && npm install && node name.mjs <world> "Zyther Kingdoms" && node finish.mjs <world>/db
3. python3 tools/world/pack.py <world>"""
import json, pathlib, sys, zipfile
root = pathlib.Path(__file__).resolve().parents[2]
world = pathlib.Path(sys.argv[1])
out = root / "dist/Nations.mcworld"
with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED, compresslevel=9) as z:
    for f in ("level.dat", "levelname.txt"):
        z.write(world / f, f)
    z.write(root / "tools/world/world_icon.jpeg", "world_icon.jpeg")
    for f in sorted((world / "db").iterdir()):
        if f.name not in ("LOCK", "LOG", "LOG.old"):
            z.write(f, f"db/{f.name}")
    for kind, name in (("behavior", "nations_bp"), ("resource", "nations_rp")):
        m = json.loads((root / "addon" / name / "manifest.json").read_text())["header"]
        z.writestr(f"world_{kind}_packs.json", json.dumps([{"pack_id": m["uuid"], "version": m["version"]}]))
        for f in sorted((root / "addon" / name).rglob("*")):
            if f.is_file():
                z.write(f, f"{kind}_packs/{name}/{f.relative_to(root / 'addon' / name)}")
print(out.relative_to(root), round(out.stat().st_size / 1e6, 1), "MB")
