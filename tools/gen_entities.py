#!/usr/bin/env python3
"""Generate the BELOW ZERO mobs from Mojang's official vanilla definitions.

Downloads the vanilla zombie and spider (behaviour + client entity) from
github.com/Mojang/bedrock-samples, keeps the parts we need, changes stats
and writes our own entities. Re-run after a game update to stay in sync.

Usage: python3 tools/gen_entities.py
"""
import copy
import json
import re
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
BP, RP = ROOT / "packs" / "BP", ROOT / "packs" / "RP"
SAMPLES = "https://raw.githubusercontent.com/Mojang/bedrock-samples/main/"


def fetch(path):
    with urllib.request.urlopen(SAMPLES + path, timeout=30) as r:
        text = r.read().decode("utf-8")
    return json.loads(strip_comments(text))


def strip_comments(text):
    """Vanilla files contain // comments; remove those outside strings."""
    out, in_str, i = [], False, 0
    while i < len(text):
        ch = text[i]
        if in_str:
            out.append(ch)
            if ch == "\\":
                out.append(text[i + 1])
                i += 1
            elif ch == '"':
                in_str = False
        elif ch == '"':
            in_str = True
            out.append(ch)
        elif text.startswith("//", i):
            while i < len(text) and text[i] != "\n":
                i += 1
            continue
        else:
            out.append(ch)
        i += 1
    return re.sub(r",(\s*[}\]])", r"\1", "".join(out))


def w(path, data):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(data, indent=2) + "\n")


HOSTILE_TO_PLAYERS = {
    "priority": 2,
    "must_see": True,
    "reselect_targets": True,
    "within_radius": 24,
    "entity_types": [{"filters": {"test": "is_family", "subject": "other", "value": "player"}, "max_dist": 32}],
}


# ------------------------------------------------------------------ ghoul
def ghoul():
    z = fetch("behavior_pack/entities/zombie.json")
    e = z["minecraft:entity"]
    keep = [
        "minecraft:attack", "minecraft:behavior.hurt_by_target", "minecraft:behavior.look_at_player",
        "minecraft:behavior.melee_box_attack", "minecraft:behavior.random_look_around",
        "minecraft:behavior.random_stroll", "minecraft:breathable", "minecraft:can_climb",
        "minecraft:collision_box", "minecraft:conditional_bandwidth_optimization", "minecraft:despawn",
        "minecraft:health", "minecraft:hurt_on_condition", "minecraft:is_hidden_when_invisible",
        "minecraft:jump.static", "minecraft:movement.basic", "minecraft:nameable", "minecraft:navigation.walk",
        "minecraft:physics", "minecraft:pushable_by_entity", "minecraft:pushable_by_block",
    ]
    comps = {k: copy.deepcopy(e["components"][k]) for k in keep if k in e["components"]}
    comps["minecraft:attack"] = {"damage": 4}
    comps["minecraft:health"] = {"value": 26, "max": 26}
    comps["minecraft:movement"] = {"value": 0.24}
    comps["minecraft:navigation.walk"] = {"can_pass_doors": True, "can_walk": True, "avoid_water": True}
    comps["minecraft:behavior.nearest_attackable_target"] = HOSTILE_TO_PLAYERS
    comps["minecraft:type_family"] = {"family": ["ghoul", "mutant", "monster", "mob"]}
    comps["minecraft:loot"] = {"table": "loot_tables/entities/ghoul.json"}
    comps["minecraft:experience_reward"] = {"on_death": "query.last_hit_by_player ? 6 : 0"}
    out = {
        "format_version": z["format_version"],
        "minecraft:entity": {
            "description": {"identifier": "belowzero:ghoul", "is_spawnable": True, "is_summonable": True,
                            "spawn_category": "monster"},
            "component_groups": {},
            "components": comps,
            "events": {},
        },
    }
    w(BP / "entities" / "ghoul.json", out)

    c = fetch("resource_pack/entity/zombie.entity.json")
    d = c["minecraft:client_entity"]["description"]
    d["identifier"] = "belowzero:ghoul"
    d["textures"] = {"default": "textures/entity/belowzero/ghoul", "baby": "textures/entity/belowzero/ghoul"}
    d["spawn_egg"] = {"base_color": "#3d4a2a", "overlay_color": "#7cff6b"}
    w(RP / "entity" / "ghoul.entity.json", c)


# ---------------------------------------------------------------- crawler
def crawler():
    s = fetch("behavior_pack/entities/spider.json")
    e = s["minecraft:entity"]
    keep = [
        "minecraft:attack", "minecraft:behavior.float", "minecraft:behavior.hurt_by_target",
        "minecraft:behavior.look_at_player", "minecraft:behavior.random_look_around",
        "minecraft:behavior.random_stroll", "minecraft:block_movement_slowdown_immunity",
        "minecraft:breathable", "minecraft:can_climb", "minecraft:collision_box",
        "minecraft:conditional_bandwidth_optimization", "minecraft:despawn", "minecraft:health",
        "minecraft:hurt_on_condition", "minecraft:is_hidden_when_invisible", "minecraft:jump.static",
        "minecraft:movement.basic", "minecraft:nameable", "minecraft:navigation.climb", "minecraft:physics",
        "minecraft:pushable_by_entity", "minecraft:pushable_by_block",
    ]
    comps = {k: copy.deepcopy(e["components"][k]) for k in keep if k in e["components"]}
    angry = e["component_groups"]["minecraft:spider_angry"]
    comps["minecraft:behavior.leap_at_target"] = copy.deepcopy(angry["minecraft:behavior.leap_at_target"])
    comps["minecraft:behavior.melee_box_attack"] = copy.deepcopy(angry["minecraft:behavior.melee_box_attack"])
    comps["minecraft:behavior.nearest_attackable_target"] = HOSTILE_TO_PLAYERS
    comps["minecraft:attack"] = {"damage": 3}
    comps["minecraft:health"] = {"value": 18, "max": 18}
    comps["minecraft:movement"] = {"value": 0.32}
    comps["minecraft:collision_box"] = {"width": 1.2, "height": 0.8}
    comps["minecraft:type_family"] = {"family": ["crawler", "mutant", "arthropod", "monster", "mob"]}
    comps["minecraft:loot"] = {"table": "loot_tables/entities/crawler.json"}
    comps["minecraft:experience_reward"] = {"on_death": "query.last_hit_by_player ? 5 : 0"}
    comps["minecraft:scale"] = {"value": 0.85}
    out = {
        "format_version": s["format_version"],
        "minecraft:entity": {
            "description": {"identifier": "belowzero:crawler", "is_spawnable": True, "is_summonable": True,
                            "spawn_category": "monster"},
            "component_groups": {},
            "components": comps,
            "events": {},
        },
    }
    w(BP / "entities" / "crawler.json", out)

    c = fetch("resource_pack/entity/spider.entity.json")
    d = c["minecraft:client_entity"]["description"]
    d["identifier"] = "belowzero:crawler"
    d["textures"] = {"default": "textures/entity/belowzero/crawler"}
    d["spawn_egg"] = {"base_color": "#2b2418", "overlay_color": "#e0443a"}
    w(RP / "entity" / "crawler.entity.json", c)


# ------------------------------------------------------- spawns and loot
def spawns_and_loot():
    overworld = {"test": "has_biome_tag", "operator": "==", "value": "overworld"}
    no_mushroom = {"test": "has_biome_tag", "operator": "!=", "value": "mooshroom_island"}
    w(BP / "spawn_rules" / "ghoul.json", {"format_version": "1.8.0", "minecraft:spawn_rules": {
        "description": {"identifier": "belowzero:ghoul", "population_control": "monster"},
        "conditions": [
            {   # The sun no longer burns anything: ghouls roam the surface by day too.
                "minecraft:spawns_on_surface": {},
                "minecraft:brightness_filter": {"min": 0, "max": 15, "adjust_for_weather": False},
                "minecraft:difficulty_filter": {"min": "easy", "max": "hard"},
                "minecraft:weight": {"default": 30},
                "minecraft:herd": {"min_size": 1, "max_size": 3},
                "minecraft:density_limit": {"surface": 6},
                "minecraft:biome_filter": [{"all_of": [overworld, no_mushroom]}],
            },
            {
                "minecraft:spawns_underground": {},
                "minecraft:brightness_filter": {"min": 0, "max": 7, "adjust_for_weather": False},
                "minecraft:difficulty_filter": {"min": "easy", "max": "hard"},
                "minecraft:weight": {"default": 25},
                "minecraft:herd": {"min_size": 1, "max_size": 2},
                "minecraft:density_limit": {"underground": 4},
                "minecraft:biome_filter": [{"all_of": [overworld, no_mushroom]}],
            },
        ]}})
    w(BP / "spawn_rules" / "crawler.json", {"format_version": "1.8.0", "minecraft:spawn_rules": {
        "description": {"identifier": "belowzero:crawler", "population_control": "monster"},
        "conditions": [{
            "minecraft:spawns_underground": {},
            "minecraft:brightness_filter": {"min": 0, "max": 7, "adjust_for_weather": False},
            "minecraft:difficulty_filter": {"min": "easy", "max": "hard"},
            "minecraft:height_filter": {"min": -64, "max": 30},
            "minecraft:weight": {"default": 35},
            "minecraft:herd": {"min_size": 1, "max_size": 2},
            "minecraft:density_limit": {"underground": 5},
            "minecraft:biome_filter": [{"all_of": [overworld, no_mushroom]}],
        }]}})

    def pool(item, lo, hi, weight=1, chance=None):
        entry = {"type": "item", "name": item, "weight": weight,
                 "functions": [{"function": "set_count", "count": {"min": lo, "max": hi}}]}
        p = {"rolls": 1, "entries": [entry]}
        if chance is not None:
            p["conditions"] = [{"condition": "random_chance", "chance": chance}]
        return p

    w(BP / "loot_tables" / "entities" / "ghoul.json", {"pools": [
        pool("minecraft:rotten_flesh", 0, 2),
        pool("minecraft:bone", 0, 1),
        pool("minecraft:iron_nugget", 1, 3, chance=0.25),
        pool("belowzero:data_disk", 1, 1, chance=0.03),
    ]})
    w(BP / "loot_tables" / "entities" / "crawler.json", {"pools": [
        pool("minecraft:string", 1, 3),
        pool("minecraft:spider_eye", 1, 1, chance=0.4),
    ]})
    w(BP / "loot_tables" / "blocks" / "uranium_ore.json", {"pools": [
        pool("belowzero:uranium_chunk", 1, 2),
    ]})


if __name__ == "__main__":
    ghoul()
    crawler()
    spawns_and_loot()
    print("entities generated")
