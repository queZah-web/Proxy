#!/usr/bin/env python3
"""Generate the JSON content of BELOW ZERO: items, blocks, recipes,
texture atlases, attachables and fogs.

Usage: python3 tools/gen_content.py
Edit the tables below, run it, and the pack files are rewritten.
"""
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
BP, RP = ROOT/"packs/BP", ROOT/"packs/RP"
FV = "1.21.60"
def w(p, data):
    p.parent.mkdir(parents=True, exist_ok=True)
    p.write_text(json.dumps(data, indent=2) + "\n")

def item(name, category, comps, group=None):
    desc = {"identifier": f"belowzero:{name}", "menu_category": {"category": category}}
    if group: desc["menu_category"]["group"] = group
    base = {"minecraft:icon": f"belowzero_{name}",
            "minecraft:display_name": {"value": f"item.belowzero.{name}"}}
    base.update(comps)
    w(BP/f"items/{name}.json", {"format_version": FV, "minecraft:item": {"description": desc, "components": base}})

def drink(name, conv, dur=1.6, anim="drink", stack=8):
    item(name, "items", {
        "minecraft:max_stack_size": stack,
        "minecraft:use_animation": anim,
        "minecraft:use_modifiers": {"use_duration": dur, "movement_modifier": 0.35},
        "minecraft:food": {"can_always_eat": True, "nutrition": 0, "saturation_modifier": 0, **({"using_converts_to": conv} if conv else {})},
    })

item("gas_mask", "equipment", {"minecraft:max_stack_size": 1,
    "minecraft:wearable": {"slot": "slot.armor.head", "protection": 1},
    "minecraft:durability": {"max_durability": 900}}, "minecraft:itemGroup.name.helmet")
for n, slot, prot, dur, grp in [("hazmat_chest","slot.armor.chest",3,600,"chestplate"),
                                 ("hazmat_legs","slot.armor.legs",2,560,"leggings"),
                                 ("hazmat_boots","slot.armor.feet",1,480,"boots")]:
    item(n, "equipment", {"minecraft:max_stack_size": 1,
        "minecraft:wearable": {"slot": slot, "protection": prot},
        "minecraft:durability": {"max_durability": dur}}, f"minecraft:itemGroup.name.{grp}")
item("oxygen_tank", "equipment", {"minecraft:max_stack_size": 1, "minecraft:allow_off_hand": True,
    "minecraft:durability": {"max_durability": 600}})
item("geiger_counter", "equipment", {"minecraft:max_stack_size": 1, "minecraft:allow_off_hand": True})
item("survival_pda", "equipment", {"minecraft:max_stack_size": 1, "minecraft:allow_off_hand": True,
    "minecraft:cooldown": {"category": "belowzero_pda", "duration": 0.5}})
item("mask_filter", "items", {"minecraft:max_stack_size": 16,
    "minecraft:cooldown": {"category": "belowzero_filter", "duration": 1.0}})
item("empty_flask", "items", {"minecraft:max_stack_size": 16})
item("activated_carbon", "items", {"minecraft:max_stack_size": 64})
item("hazmat_fabric", "items", {"minecraft:max_stack_size": 64})
drink("dirty_water_flask", "belowzero:empty_flask")
drink("purified_water_flask", "belowzero:empty_flask")
drink("rad_pills", None, dur=1.0, anim="eat", stack=16)

# ---- block
w(BP/"blocks/emergency_light.json", {"format_version": FV, "minecraft:block": {
    "description": {"identifier": "belowzero:emergency_light", "menu_category": {"category": "construction"}},
    "components": {
        "minecraft:display_name": "tile.belowzero.emergency_light",
        "minecraft:light_emission": 15,
        "minecraft:light_dampening": 15,
        "minecraft:destructible_by_mining": {"seconds_to_destroy": 0.6},
        "minecraft:destructible_by_explosion": {"explosion_resistance": 3},
        "minecraft:geometry": "minecraft:geometry.full_block",
        "minecraft:material_instances": {"*": {"texture": "belowzero_emergency_light", "render_method": "opaque"}},
        "minecraft:map_color": "#fff1b8"}}})

# ---- recipes
# Recipes are collected first and written at the end, so every recipe can be
# assigned to its crafting station (STATIONS) and exported to the codex.
UNLOCK = [{"context": "AlwaysUnlocked"}]
RECIPES = {}
def shaped(name, pattern, key, count=1, result=None):
    RECIPES[name] = {"kind": "shaped", "pattern": pattern, "key": key, "count": count,
                     "result": result or f"belowzero:{name}"}
def shapeless(name, ings, count=1, result=None):
    RECIPES[name] = {"kind": "shapeless", "ingredients": list(ings), "count": count,
                     "result": result or f"belowzero:{name}"}
def furnace(name, inp, out, tags=("furnace",)):
    RECIPES[name] = {"kind": "furnace", "input": inp, "result": out, "count": 1, "tags": list(tags)}

def ing(v):
    return {"tag": v[1:]} if v.startswith("#") else {"item": v}

def write_recipes(stations):
    for old in (BP / "recipes").glob("*.json"):
        old.unlink()
    for name, r in RECIPES.items():
        if r["kind"] == "furnace":
            body = {"minecraft:recipe_furnace": {"description": {"identifier": f"belowzero:{name}"},
                    "tags": r["tags"], "input": r["input"], "output": r["result"]}}
            r["station"] = "furnace"
        else:
            st = stations.get(name, "crafting_table")
            r["station"] = st
            common = {"description": {"identifier": f"belowzero:{name}"}, "tags": ["crafting_table"] + ([st] if st != "crafting_table" else []), "unlock": UNLOCK,
                      "result": {"item": r["result"], "count": r["count"]}}
            if r["kind"] == "shaped":
                body = {"minecraft:recipe_shaped": {**common, "pattern": r["pattern"],
                        "key": {k: ing(v) for k, v in r["key"].items()}}}
            else:
                body = {"minecraft:recipe_shapeless": {**common, "ingredients": [ing(i) for i in r["ingredients"]]}}
        w(BP/f"recipes/{name}.json", {"format_version": FV, **body})

N, I, C, G = "minecraft:iron_nugget", "minecraft:iron_ingot", "minecraft:copper_ingot", "minecraft:glass_pane"
AC, F = "belowzero:activated_carbon", "belowzero:hazmat_fabric"
furnace("activated_carbon", "minecraft:charcoal", AC)
furnace("purified_water_flask", "belowzero:dirty_water_flask", "belowzero:purified_water_flask",
        ("furnace", "smoker", "campfire", "soul_campfire"))
shaped("mask_filter", [" N ", "NCN", " N "], {"N": N, "C": AC})
shaped("gas_mask", ["III", "GFG", "S S"], {"I": I, "G": G, "F": "belowzero:mask_filter", "S": "minecraft:string"})
shapeless("hazmat_fabric", ["minecraft:string"] * 3 + [AC, C], 2)
shaped("hazmat_chest", ["F F", "FFF", "FFF"], {"F": F})
shaped("hazmat_legs", ["FFF", "F F", "F F"], {"F": F})
shaped("hazmat_boots", ["F F", "F F"], {"F": F})
shaped("geiger_counter", ["CGC", "RIR", "CCC"], {"C": C, "G": G, "R": "minecraft:redstone", "I": I})
shaped("survival_pda", ["CCC", "CGC", "CRC"], {"C": C, "G": G, "R": "minecraft:redstone"})
shaped("oxygen_tank", ["INI", "I I", "III"], {"I": I, "N": N})
shaped("empty_flask", [" N ", "G G", " G "], {"N": N, "G": "minecraft:glass"}, 2)
shapeless("rad_pills", [AC, AC, "minecraft:bone_meal", "minecraft:red_mushroom"], 2)
shaped("emergency_light", ["NNN", "GTG", "NNN"], {"N": N, "G": G, "T": "minecraft:torch"}, 2)


# =================================================================== PHASE 2
# ---- parts and food
for n in ["copper_coil", "circuit_board", "machine_frame"]:
    item(n, "items", {"minecraft:max_stack_size": 64})
for n, nut in [("fungal_ration", 6), ("nutrient_paste", 5)]:
    item(n, "items", {
        "minecraft:max_stack_size": 16,
        "minecraft:use_animation": "eat",
        "minecraft:use_modifiers": {"use_duration": 1.6, "movement_modifier": 0.35},
        "minecraft:food": {"nutrition": nut, "saturation_modifier": 0.6, "using_converts_to": "minecraft:bowl"},
    })

# ---- machines: name -> (map color, light when on, special faces)
MACHINE_BLOCKS = {
    "hand_crank_generator": ("#8a4a22", 0, {}),
    "combustion_generator": ("#3a3f44", 10, {}),
    "solar_panel": ("#1f4f9c", 0, {"up": "solar_top"}),
    "battery_bank": ("#2f8f2a", 0, {}),
    "power_pylon": ("#c8773c", 0, {"up": "pylon_top"}),
    "air_scrubber": ("#6d757d", 4, {}),
    "oxygen_generator": ("#4fc3f7", 4, {}),
    "decon_shower": ("#1f6f9c", 4, {"up": "shower_top"}),
    "heater": ("#e0443a", 8, {}),
    "water_purifier": ("#4fc3f7", 4, {}),
    "grow_lamp": ("#d77cff", 15, {"down": "grow_lamp_down"}),
    # phase 3
    "analysis_table": ("#7cff6b", 6, {"up": "analysis_top"}),
    # phase 4
    "rtg_generator": ("#3a5a2a", 0, {"up": "rtg_top"}),
    # phase 7
    "mechanical_sieve": ("#8a6a3a", 4, {"up": "mech_sieve_top"}),
}
MACHINE_TEXTURES = set()

def machine_block(name, color, light, special):
    front = f"bz_{name}_front"
    mats = {"*": {"texture": "bz_machine_side", "render_method": "opaque"},
            "up": {"texture": "bz_machine_top", "render_method": "opaque"},
            "down": {"texture": "bz_machine_top", "render_method": "opaque"},
            "north": {"texture": front, "render_method": "opaque"}}
    for face, tex in special.items():
        mats[face] = {"texture": f"bz_{tex}", "render_method": "opaque"}
        MACHINE_TEXTURES.add(f"bz_{tex}")
    mats_on = json.loads(json.dumps(mats))
    mats_on["north"]["texture"] = front + "_on"
    if "down" in special:
        mats_on["down"]["texture"] = f"bz_{special['down']}_on"
        MACHINE_TEXTURES.add(f"bz_{special['down']}_on")
    MACHINE_TEXTURES.update({front, front + "_on"})
    on_components = {"minecraft:material_instances": mats_on}
    if light:
        on_components["minecraft:light_emission"] = light
    rot = {"north": 0, "west": 90, "south": 180, "east": -90}
    perms = [{"condition": f"q.block_state('minecraft:cardinal_direction') == '{d}'",
              "components": {"minecraft:transformation": {"rotation": [0, r, 0]}}} for d, r in rot.items()]
    perms.append({"condition": "q.block_state('belowzero:on')", "components": on_components})
    w(BP / f"blocks/{name}.json", {"format_version": "1.21.90", "minecraft:block": {
        "description": {
            "identifier": f"belowzero:{name}",
            "menu_category": {"category": "items"},
            "states": {"belowzero:on": [False, True]},
            "traits": {"minecraft:placement_direction": {
                "enabled_states": ["minecraft:cardinal_direction"], "y_rotation_offset": 180}}},
        "components": {
            "belowzero:machine": {},
            "minecraft:display_name": f"tile.belowzero.{name}",
            "minecraft:destructible_by_mining": {"seconds_to_destroy": 2.0},
            "minecraft:destructible_by_explosion": {"explosion_resistance": 8},
            "minecraft:geometry": "minecraft:geometry.full_block",
            "minecraft:material_instances": mats,
            "minecraft:map_color": color},
        "permutations": perms}})

for name, (color, light, special) in MACHINE_BLOCKS.items():
    machine_block(name, color, light, special)
MACHINE_TEXTURES.update({"bz_machine_side", "bz_machine_top"})

# ---- phase 2 recipes
K, B, FR = "belowzero:copper_coil", "belowzero:circuit_board", "belowzero:machine_frame"
shaped("copper_coil", ["CCC", "CIC", "CCC"], {"C": C, "I": I}, 2)
shaped("circuit_board", ["RGR", "CCC"], {"R": "minecraft:redstone", "G": "minecraft:gold_nugget", "C": C}, 2)
shaped("machine_frame", ["ICI", "CRC", "ICI"], {"I": I, "C": C, "R": "minecraft:redstone"}, 2)
shaped("hand_crank_generator", [" L ", "KFK"], {"L": "minecraft:lever", "K": K, "F": FR})
shaped("combustion_generator", ["KFK", "IUI"], {"K": K, "F": FR, "I": I, "U": "minecraft:furnace"})
shaped("solar_panel", ["GGG", "LBL", "IFI"], {"G": "minecraft:glass", "L": "minecraft:lapis_lazuli", "B": B, "I": I, "F": FR})
shaped("battery_bank", ["CBC", "RFR", "CBC"], {"C": C, "B": B, "R": "minecraft:redstone", "F": FR})
shaped("power_pylon", [" K ", " I ", "III"], {"K": K, "I": I})
shaped("water_purifier", ["IUI", "GFG", "IBI"], {"I": I, "U": "minecraft:bucket", "G": "minecraft:glass", "F": FR, "B": B})
shaped("oxygen_generator", ["ITI", "KFK", "IBI"], {"I": I, "T": "belowzero:oxygen_tank", "K": K, "F": FR, "B": B})
shaped("air_scrubber", ["MMM", "KFK", "IBI"], {"M": "belowzero:mask_filter", "K": K, "F": FR, "I": I, "B": B})
shaped("decon_shower", ["IUI", "PFP", "IBI"], {"I": I, "U": "minecraft:bucket", "P": "minecraft:iron_bars", "F": FR, "B": B})
shaped("heater", ["IKI", "KFK", "IBI"], {"I": I, "K": K, "F": FR, "B": B})
shaped("grow_lamp", ["IEI", "GBG"], {"I": I, "E": "belowzero:emergency_light", "G": G, "B": B})
shaped("analysis_table", ["GBG", "CFC", "III"], {"G": G, "B": B, "C": C, "F": FR, "I": I})
shapeless("fungal_ration", ["minecraft:brown_mushroom", "minecraft:brown_mushroom", "minecraft:red_mushroom", "minecraft:bowl"], 2)
shapeless("nutrient_paste", ["minecraft:bowl", "minecraft:glow_berries", "minecraft:brown_mushroom", "minecraft:bone_meal"])


# =================================================================== PHASE 4
item("uranium_chunk", "items", {"minecraft:max_stack_size": 64, "minecraft:glint": True})
item("data_disk", "items", {"minecraft:max_stack_size": 1,
    "minecraft:cooldown": {"category": "belowzero_disk", "duration": 0.5}})

w(BP / "blocks/uranium_ore.json", {"format_version": FV, "minecraft:block": {
    "description": {"identifier": "belowzero:uranium_ore", "menu_category": {"category": "nature"}},
    "components": {
        "minecraft:display_name": "tile.belowzero.uranium_ore",
        "minecraft:light_emission": 5,
        "minecraft:destructible_by_mining": {"seconds_to_destroy": 4.5},
        "minecraft:destructible_by_explosion": {"explosion_resistance": 6},
        "minecraft:loot": "loot_tables/blocks/uranium_ore.json",
        "minecraft:geometry": "minecraft:geometry.full_block",
        "minecraft:material_instances": {"*": {"texture": "belowzero_uranium_ore", "render_method": "opaque"}},
        "minecraft:map_color": "#3f6f2a"}}})

# Uranium veins in the deep rock (world generation, no experiments needed).
w(BP / "features/uranium_ore_feature.json", {"format_version": "1.13.0", "minecraft:ore_feature": {
    "description": {"identifier": "belowzero:uranium_ore_feature"},
    "count": 5,
    "replace_rules": [{"places_block": "belowzero:uranium_ore",
                       "may_replace": ["minecraft:deepslate", "minecraft:tuff", "minecraft:stone"]}]}})
w(BP / "feature_rules/uranium_ore_rule.json", {"format_version": "1.13.0", "minecraft:feature_rules": {
    "description": {"identifier": "belowzero:uranium_ore_rule", "places_feature": "belowzero:uranium_ore_feature"},
    "conditions": {"placement_pass": "underground_pass",
                   "minecraft:biome_filter": [{"test": "has_biome_tag", "operator": "==", "value": "overworld"}]},
    "distribution": {"iterations": 2, "coordinate_eval_order": "zyx",
                     "x": {"distribution": "uniform", "extent": [0, 16]},
                     "y": {"distribution": "uniform", "extent": [-60, -16]},
                     "z": {"distribution": "uniform", "extent": [0, 16]}}}})

shaped("rtg_generator", ["IUI", "BFK", "IUI"], {"I": "minecraft:iron_block", "U": "belowzero:uranium_chunk",
                                               "B": B, "F": FR, "K": K})

# =================================================================== PHASE 5
item("trade_chip", "items", {"minecraft:max_stack_size": 64})
item("builder_tablet", "items", {"minecraft:max_stack_size": 1,
    "minecraft:cooldown": {"category": "belowzero_tablet", "duration": 0.5}})
item("research_data", "items", {"minecraft:max_stack_size": 64})

w(BP / "blocks/colony_core.json", {"format_version": "1.21.90", "minecraft:block": {
    "description": {"identifier": "belowzero:colony_core", "menu_category": {"category": "items"}},
    "components": {
        "belowzero:colony": {},
        "minecraft:display_name": "tile.belowzero.colony_core",
        "minecraft:light_emission": 7,
        "minecraft:destructible_by_mining": {"seconds_to_destroy": 3.0},
        "minecraft:destructible_by_explosion": {"explosion_resistance": 1200},
        "minecraft:geometry": "minecraft:geometry.full_block",
        "minecraft:material_instances": {
            "*": {"texture": "bz_colony_side", "render_method": "opaque"},
            "up": {"texture": "bz_colony_top", "render_method": "opaque"},
            "down": {"texture": "bz_machine_top", "render_method": "opaque"}},
        "minecraft:map_color": "#e8c547"}}})
MACHINE_TEXTURES.update({"bz_colony_side", "bz_colony_top"})

shaped("colony_core", ["CBC", "DFD", "III"], {"C": C, "B": B, "D": "belowzero:data_disk", "F": FR,
                                             "I": "minecraft:iron_block"})
shaped("builder_tablet", ["CGC", "CBC", "CRC"], {"C": C, "G": "minecraft:glass", "B": B, "R": "minecraft:redstone"})

# =================================================================== PHASE 6
item("repair_kit", "items", {"minecraft:max_stack_size": 16,
    "minecraft:cooldown": {"category": "belowzero_repair", "duration": 0.5}})
item("rover_kit", "items", {"minecraft:max_stack_size": 1,
    "minecraft:cooldown": {"category": "belowzero_rover", "duration": 1.0}})
shaped("repair_kit", ["INI", "KCK", "ISI"], {"I": "minecraft:iron_nugget", "N": "minecraft:iron_ingot", "K": K,
                                            "C": "minecraft:copper_ingot", "S": "minecraft:string"}, 2)

# =================================================================== PHASE 7
EXTRA_TERRAIN = {}

def simple_block(name, tex, category="nature", seconds=0.6, color="#777777", sound=None, extra=None):
    comps = {
        "minecraft:display_name": f"tile.belowzero.{name}",
        "minecraft:destructible_by_mining": {"seconds_to_destroy": seconds},
        "minecraft:destructible_by_explosion": {"explosion_resistance": 2},
        "minecraft:geometry": "minecraft:geometry.full_block",
        "minecraft:material_instances": {"*": {"texture": tex, "render_method": "opaque"}},
        "minecraft:map_color": color}
    if extra: comps.update(extra)
    w(BP/f"blocks/{name}.json", {"format_version": "1.21.90", "minecraft:block": {
        "description": {"identifier": f"belowzero:{name}", "menu_category": {"category": category}},
        "components": comps}})
    EXTRA_TERRAIN[tex] = f"textures/blocks/{tex}"

# ---- crushed materials (hammer) and city ash
simple_block("dust", "bz_dust", seconds=0.5, color="#d8d2c4")
simple_block("ash", "bz_ash", seconds=0.5, color="#5a5754")

# ---- crafting stations: real crafting grids with their own recipes
BENCHES = {
    "engineering_bench": ("belowzero_engineering", "#c8773c"),
    "chemistry_station": ("belowzero_chemistry", "#4fc3f7"),
    "armory_bench": ("belowzero_armory", "#6d757d"),
}
for name, (tag, color) in BENCHES.items():
    for f in ("top", "side", "front"):
        EXTRA_TERRAIN[f"bz_{name}_{f}"] = f"textures/blocks/bz_{name}_{f}"
    w(BP/f"blocks/{name}.json", {"format_version": "1.21.90", "minecraft:block": {
        "description": {"identifier": f"belowzero:{name}", "menu_category": {"category": "items"},
                        "traits": {"minecraft:placement_direction": {
                            "enabled_states": ["minecraft:cardinal_direction"], "y_rotation_offset": 180}}},
        "components": {
            "minecraft:display_name": f"tile.belowzero.{name}",
            "minecraft:crafting_table": {"crafting_tags": [tag], "table_name": f"tile.belowzero.{name}"},
            "minecraft:destructible_by_mining": {"seconds_to_destroy": 2.5},
            "minecraft:destructible_by_explosion": {"explosion_resistance": 6},
            "minecraft:geometry": "minecraft:geometry.full_block",
            "minecraft:material_instances": {
                "*": {"texture": f"bz_{name}_side", "render_method": "opaque"},
                "up": {"texture": f"bz_{name}_top", "render_method": "opaque"},
                "down": {"texture": "bz_machine_top", "render_method": "opaque"},
                "north": {"texture": f"bz_{name}_front", "render_method": "opaque"}},
            "minecraft:map_color": color},
        "permutations": [{"condition": f"q.block_state('minecraft:cardinal_direction') == '{d}'",
                          "components": {"minecraft:transformation": {"rotation": [0, r, 0]}}}
                         for d, r in {"north": 0, "west": 90, "south": 180, "east": -90}.items()]}})

# ---- manual sieves (click to sift; see scripts/sieve.js)
SIEVE_CONTENT = ["", "bz_c_dirt", "bz_c_gravel", "bz_c_sand", "bz_dust", "bz_ash", "bz_c_red_sand", "bz_c_soul_sand"]
for _t in ("dirt", "gravel", "sand", "red_sand", "soul_sand"):
    EXTRA_TERRAIN[f"bz_c_{_t}"] = f"textures/blocks/{_t}"
w(RP/"models/blocks/sieve.geo.json", {"format_version": "1.12.0", "minecraft:geometry": [{
    "description": {"identifier": "geometry.belowzero.sieve", "texture_width": 16, "texture_height": 16},
    "bones": [
        {"name": "legs", "pivot": [0, 0, 0], "cubes": [
            {"origin": [x, 0, z], "size": [2, 11, 2], "uv": [0, 0]} for x in (-8, 6) for z in (-8, 6)]},
        {"name": "frame", "pivot": [0, 0, 0], "cubes": [
            {"origin": [-8, 11, -8], "size": [16, 4, 1], "uv": [0, 0]},
            {"origin": [-8, 11, 7], "size": [16, 4, 1], "uv": [0, 0]},
            {"origin": [-8, 11, -7], "size": [1, 4, 14], "uv": [0, 0]},
            {"origin": [7, 11, -7], "size": [1, 4, 14], "uv": [0, 0]}]},
        {"name": "mesh", "pivot": [0, 0, 0], "cubes": [
            {"origin": [-7, 11.5, -7], "size": [14, 0.5, 14],
             "uv": {"up": {"uv": [1, 1], "uv_size": [14, 14], "material_instance": "mesh"},
                    "down": {"uv": [1, 1], "uv_size": [14, 14], "material_instance": "mesh"}}}]},
        *[{"name": f"c{i}", "pivot": [0, 0, 0], "cubes": [
            {"origin": [-7, 12 + (i - 1), -7], "size": [14, 1, 14],
             "uv": {f: {"uv": [1, 1], "uv_size": [14, 1 if f not in ("up", "down") else 14],
                        "material_instance": "content"} for f in ("north", "south", "east", "west", "up", "down")}}]}
          for i in (1, 2, 3)],
    ]}]})
for name, frame_tex, mesh_tex, seconds in (("sieve", "bz_sieve_frame", "bz_sieve_mesh", 1.0),
                                           ("iron_sieve", "bz_iron_sieve_frame", "bz_iron_sieve_mesh", 2.0)):
    EXTRA_TERRAIN[frame_tex] = f"textures/blocks/{frame_tex}"
    EXTRA_TERRAIN[mesh_tex] = f"textures/blocks/{mesh_tex}"
    perms = []
    for i, tex in enumerate(SIEVE_CONTENT):
        if not tex:
            continue
        perms.append({"condition": f"q.block_state('belowzero:content') == {i}",
                      "components": {"minecraft:material_instances": {
                          "*": {"texture": frame_tex, "render_method": "alpha_test"},
                          "mesh": {"texture": mesh_tex, "render_method": "alpha_test"},
                          "content": {"texture": tex, "render_method": "opaque"}}}})
    w(BP/f"blocks/{name}.json", {"format_version": "1.21.90", "minecraft:block": {
        "description": {"identifier": f"belowzero:{name}", "menu_category": {"category": "items"},
                        "states": {"belowzero:content": list(range(len(SIEVE_CONTENT))),
                                   "belowzero:level": [0, 1, 2, 3]}},
        "components": {
            "belowzero:sieve": {},
            "minecraft:display_name": f"tile.belowzero.{name}",
            "minecraft:destructible_by_mining": {"seconds_to_destroy": seconds},
            "minecraft:destructible_by_explosion": {"explosion_resistance": 3},
            "minecraft:collision_box": {"origin": [-8, 0, -8], "size": [16, 15, 16]},
            "minecraft:selection_box": {"origin": [-8, 0, -8], "size": [16, 15, 16]},
            "minecraft:light_dampening": 0,
            "minecraft:geometry": {"identifier": "geometry.belowzero.sieve", "bone_visibility": {
                "c1": "q.block_state('belowzero:level') >= 1",
                "c2": "q.block_state('belowzero:level') >= 2",
                "c3": "q.block_state('belowzero:level') >= 3"}},
            "minecraft:material_instances": {
                "*": {"texture": frame_tex, "render_method": "alpha_test"},
                "mesh": {"texture": mesh_tex, "render_method": "alpha_test"},
                "content": {"texture": "bz_c_dirt", "render_method": "opaque"}},
            "minecraft:map_color": "#8a6a3a"},
        "permutations": perms}})

# ---- tools: hammers crush stone -> gravel -> sand -> dust (scripts/hammer.js)
CRUSHABLE = ["minecraft:stone", "minecraft:cobblestone", "minecraft:deepslate", "minecraft:cobbled_deepslate",
             "minecraft:andesite", "minecraft:diorite", "minecraft:granite", "minecraft:tuff", "minecraft:gravel",
             "minecraft:sand", "minecraft:red_sand", "minecraft:blackstone", "minecraft:calcite"]
for name, dur, dmg, speed, tier in (("stone_hammer", 160, 4, 4, "stone"), ("iron_hammer", 600, 5, 6, "iron"),
                                    ("diamond_hammer", 1800, 6, 9, "diamond")):
    item(name, "equipment", {
        "minecraft:max_stack_size": 1, "minecraft:hand_equipped": True,
        "minecraft:durability": {"max_durability": dur}, "minecraft:damage": dmg,
        "minecraft:enchantable": {"slot": "pickaxe", "value": 10},
        "minecraft:tags": {"tags": ["minecraft:is_pickaxe", f"minecraft:{tier}_tier", "belowzero:hammer"]},
        "minecraft:digger": {"use_efficiency": True, "destroy_speeds": [
            {"block": b, "speed": speed} for b in CRUSHABLE] + [
            {"block": {"tags": "q.any_tag('stone', 'metal')"}, "speed": max(2, speed - 2)}]},
    }, "minecraft:itemGroup.name.pickaxe")

# ---- weapons
for name, dur, dmg in (("lead_pipe", 260, 6), ("machete", 450, 7)):
    item(name, "equipment", {
        "minecraft:max_stack_size": 1, "minecraft:hand_equipped": True,
        "minecraft:durability": {"max_durability": dur}, "minecraft:damage": dmg,
        "minecraft:enchantable": {"slot": "sword", "value": 12},
        "minecraft:tags": {"tags": ["minecraft:is_sword"]},
        "minecraft:can_destroy_in_creative": False,
    }, "minecraft:itemGroup.name.sword")

# ---- survival items
item("military_mask", "equipment", {"minecraft:max_stack_size": 1,
    "minecraft:wearable": {"slot": "slot.armor.head", "protection": 2},
    "minecraft:durability": {"max_durability": 1800}}, "minecraft:itemGroup.name.helmet")
item("canned_food", "equipment", {
    "minecraft:max_stack_size": 16, "minecraft:use_animation": "eat",
    "minecraft:use_modifiers": {"use_duration": 1.6, "movement_modifier": 0.35},
    "minecraft:food": {"nutrition": 7, "saturation_modifier": 0.8, "using_converts_to": "belowzero:empty_can"},
}, "minecraft:itemGroup.name.miscFood")
item("empty_can", "items", {"minecraft:max_stack_size": 64})
item("fuel_canister", "items", {"minecraft:max_stack_size": 8})
item("first_aid_kit", "equipment", {
    "minecraft:max_stack_size": 8, "minecraft:use_animation": "eat",
    "minecraft:use_modifiers": {"use_duration": 2.0, "movement_modifier": 0.3},
    "minecraft:food": {"can_always_eat": True, "nutrition": 0, "saturation_modifier": 0},
})

# ---- container UI pieces (locked in machine inventories, never obtainable)
UI_ITEMS = ["ui_blank"] + [f"ui_arrow_{i}" for i in range(9)] + [f"ui_fire_{i}" for i in range(5)]
for n in UI_ITEMS:
    item(n, "none", {"minecraft:max_stack_size": 1, "minecraft:should_despawn": True})

# ---- recipes (station assigned below)
P, S_, ST = "#minecraft:planks", "minecraft:string", "minecraft:stick"
shaped("sieve", ["PSP", "P P", "T T"], {"P": P, "S": S_, "T": ST})
shaped("iron_sieve", ["IBI", "I I", "N N"], {"I": I, "B": "minecraft:iron_bars", "N": N})
shaped("stone_hammer", [" C ", " TC", "T  "], {"C": "minecraft:cobblestone", "T": ST})
shaped("iron_hammer", [" B ", " TB", "T  "], {"B": "minecraft:iron_block", "T": ST})
shaped("diamond_hammer", [" D ", " TD", "T  "], {"D": "minecraft:diamond", "T": ST})
shaped("engineering_bench", ["CCC", "ITI", "I I"], {"C": C, "I": I, "T": "minecraft:crafting_table"})
shaped("chemistry_station", ["GBG", "ITI", "CAC"], {"G": "minecraft:glass", "B": "minecraft:glass_bottle", "I": I,
                                                   "T": "minecraft:crafting_table", "C": "minecraft:cobblestone", "A": AC})
shaped("armory_bench", ["III", "LTL", "S S"], {"I": I, "L": "minecraft:leather", "T": "minecraft:crafting_table",
                                              "S": "minecraft:stone"})
shaped("lead_pipe", ["  I", " I ", "I  "], {"I": I})
shaped("machete", ["  I", " I ", "L  "], {"I": I, "L": "minecraft:leather"})
shaped("military_mask", ["IFI", "GMG", "NCN"], {"I": I, "F": F, "G": G, "M": "belowzero:gas_mask", "N": N,
                                               "C": "belowzero:circuit_board"})
shaped("canned_food", ["N", "M", "N"], {"N": N, "M": "minecraft:cooked_beef"}, 2)
shaped("canned_food_pork", ["N", "M", "N"], {"N": N, "M": "minecraft:cooked_porkchop"}, 2, "belowzero:canned_food")
shaped("canned_food_mutton", ["N", "M", "N"], {"N": N, "M": "minecraft:cooked_mutton"}, 2, "belowzero:canned_food")
shaped("canned_food_reuse", ["E", "M"], {"E": "belowzero:empty_can", "M": "minecraft:cooked_beef"}, 1, "belowzero:canned_food")
furnace("empty_can_smelt", "belowzero:empty_can", "minecraft:iron_nugget")
shapeless("fuel_canister", [I, I, "minecraft:coal", "minecraft:coal", "minecraft:coal", "minecraft:coal",
                            "minecraft:gunpowder"])
shapeless("first_aid_kit", ["minecraft:paper", "minecraft:paper", "minecraft:white_wool", S_, "minecraft:glow_berries"])
shapeless("research_data", ["minecraft:book", "minecraft:redstone", "minecraft:glowstone_dust", "minecraft:amethyst_shard"])
shaped("mechanical_sieve", ["IBI", "KSK", "ICI"], {"I": I, "B": "belowzero:circuit_board", "K": "belowzero:copper_coil",
                                                  "S": "belowzero:iron_sieve", "C": "belowzero:machine_frame"})

# ---- which station crafts what (everything else: the vanilla crafting table)
ENG, CHEM, ARM = "belowzero_engineering", "belowzero_chemistry", "belowzero_armory"
STATIONS = {
    **{n: ENG for n in ["copper_coil", "circuit_board", "machine_frame", "geiger_counter", "oxygen_tank",
                        "hand_crank_generator", "combustion_generator", "solar_panel", "battery_bank", "power_pylon",
                        "water_purifier", "oxygen_generator", "air_scrubber", "decon_shower", "heater", "grow_lamp",
                        "analysis_table", "rtg_generator", "colony_core", "builder_tablet", "repair_kit",
                        "mechanical_sieve"]},
    **{n: CHEM for n in ["rad_pills", "first_aid_kit", "fuel_canister", "research_data", "hazmat_fabric",
                         "nutrient_paste"]},
    **{n: ARM for n in ["hazmat_chest", "hazmat_legs", "hazmat_boots", "military_mask", "lead_pipe", "machete"]},
}

write_recipes(STATIONS)

# ---- RP texture atlases
names = ["gas_mask","hazmat_chest","hazmat_legs","hazmat_boots","oxygen_tank","geiger_counter","survival_pda",
         "mask_filter","empty_flask","activated_carbon","hazmat_fabric","dirty_water_flask","purified_water_flask","rad_pills",
         "copper_coil","circuit_board","machine_frame","fungal_ration","nutrient_paste",
         "uranium_chunk","data_disk","trade_chip","builder_tablet","research_data","repair_kit","rover_kit",
         "stone_hammer","iron_hammer","diamond_hammer","lead_pipe","machete","military_mask","canned_food","empty_can",
         "fuel_canister","first_aid_kit", *UI_ITEMS]
w(RP/"textures/item_texture.json", {"resource_pack_name": "belowzero", "texture_name": "atlas.items",
    "texture_data": {f"belowzero_{n}": {"textures": f"textures/items/belowzero_{n}"} for n in names}})
w(RP/"textures/terrain_texture.json", {"resource_pack_name": "belowzero", "texture_name": "atlas.terrain",
    "padding": 8, "num_mip_levels": 4,
    "texture_data": {
        "belowzero_emergency_light": {"textures": "textures/blocks/belowzero_emergency_light"},
        "belowzero_uranium_ore": {"textures": "textures/blocks/belowzero_uranium_ore"},
        **{t: {"textures": f"textures/blocks/{t}"} for t in sorted(MACHINE_TEXTURES)},
        **{t: {"textures": p} for t, p in EXTRA_TERRAIN.items()}}})

# ---- attachables (worn armor visuals)
def attach(name, tex, geo, var):
    w(RP/f"attachables/{name}.json", {"format_version": "1.10.0", "minecraft:attachable": {"description": {
        "identifier": f"belowzero:{name}",
        "materials": {"default": "armor", "enchanted": "armor_enchanted"},
        "textures": {"default": f"textures/models/armor/{tex}", "enchanted": "textures/misc/enchanted_actor_glint"},
        "geometry": {"default": f"geometry.humanoid.armor.{geo}"},
        "scripts": {"parent_setup": f"variable.{var}_layer_visible = 0.0;"},
        "render_controllers": ["controller.render.armor"]}}})
attach("gas_mask", "belowzero_gas_mask_1", "helmet", "helmet")
attach("military_mask", "belowzero_military_mask_1", "helmet", "helmet")
attach("hazmat_chest", "belowzero_hazmat_1", "chestplate", "chest")
attach("hazmat_legs", "belowzero_hazmat_2", "leggings", "leg")
attach("hazmat_boots", "belowzero_hazmat_1", "boots", "boot")

# ---- fogs
def fog(name, start, end, color):
    w(RP/f"fogs/{name}.json", {"format_version": "1.16.100", "minecraft:fog_settings": {
        "description": {"identifier": f"belowzero:{name}"},
        "distance": {"air": {"fog_start": start, "fog_end": end, "fog_color": color, "render_distance_type": "fixed"}}}})
fog("toxic_fog", 6, 48, "#6f7a3a")
fog("storm_fog", 1, 16, "#4a5228")
print(f"content generated ({len(MACHINE_TEXTURES)} machine textures)")
print(" ".join(sorted(MACHINE_TEXTURES)))
