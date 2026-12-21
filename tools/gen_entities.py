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


# --------------------------------------------------------------- survivor
PROF_COUNT = 11


def survivor():
    """A human survivor on our own player-shaped model (see survivor_client).
    The profession (entity property belowzero:prof) and look (male/female)
    choose the skin and the accessories."""
    comps = {
        "minecraft:health": {"value": 20, "max": 20},
        "minecraft:movement": {"value": 0.3},
        "minecraft:movement.basic": {},
        "minecraft:jump.static": {},
        "minecraft:navigation.walk": {"can_path_over_water": True, "can_pass_doors": True, "can_open_doors": True,
                                      "avoid_water": True, "avoid_damage_blocks": True},
        "minecraft:annotation.open_door": {},
        "minecraft:collision_box": {"width": 0.6, "height": 1.9},
        "minecraft:equipment": {"slot_drop_chance": [{"slot": "slot.weapon.mainhand", "drop_chance": 0}]},
        "minecraft:physics": {},
        "minecraft:pushable": {"is_pushable": True, "is_pushable_by_piston": True},
        "minecraft:breathable": {"total_supply": 15, "suffocate_time": 0},
        "minecraft:nameable": {"allow_name_tag_renaming": False, "always_show": False},
        "minecraft:persistent": {},
        "minecraft:conditional_bandwidth_optimization": {},
        "minecraft:type_family": {"family": ["survivor", "npc", "mob"]},
        "minecraft:loot": {"table": "loot_tables/empty.json"},
        "minecraft:behavior.float": {"priority": 0},
        "minecraft:behavior.panic": {"priority": 1, "speed_multiplier": 1.3},
        "minecraft:behavior.avoid_mob_type": {"priority": 2, "entity_types": [{
            "filters": {"test": "is_family", "subject": "other", "value": "mutant"},
            "max_dist": 10, "walk_speed_multiplier": 1.0, "sprint_speed_multiplier": 1.3}]},
        "minecraft:behavior.look_at_player": {"priority": 7, "look_distance": 8, "probability": 0.04},
        "minecraft:behavior.random_look_around": {"priority": 8},
    }
    out = {
        "format_version": "1.21.90",
        "minecraft:entity": {
            "description": {
                "identifier": "belowzero:survivor", "is_spawnable": True, "is_summonable": True,
                "properties": {
                    "belowzero:prof": {"type": "int", "range": [0, PROF_COUNT - 1], "default": 0, "client_sync": True},
                    "belowzero:look": {"type": "int", "range": [0, 1], "default": 0, "client_sync": True},
                },
            },
            "component_groups": {
                # A stranded survivor wanders only a little.
                "belowzero:stranded": {
                    "minecraft:behavior.random_stroll": {"priority": 6, "speed_multiplier": 0.6, "xz_dist": 3},
                },
                # A settler lives at the colony: the script keeps them near the core.
                "belowzero:settler": {
                    "minecraft:behavior.random_stroll": {"priority": 6, "speed_multiplier": 0.7, "xz_dist": 8},
                    "minecraft:behavior.move_indoors": {"priority": 5, "speed_multiplier": 0.8, "timeout_cooldown": 8},
                },
            },
            "components": comps,
            "events": {
                "minecraft:entity_spawned": {"add": {"component_groups": ["belowzero:stranded"]}},
                "belowzero:settle": {"remove": {"component_groups": ["belowzero:stranded"]},
                                     "add": {"component_groups": ["belowzero:settler"]}},
                "belowzero:unsettle": {"remove": {"component_groups": ["belowzero:settler"]},
                                       "add": {"component_groups": ["belowzero:stranded"]}},
            },
        },
    }
    w(BP / "entities" / "survivor.json", out)

    survivor_client()


def cube(origin, size, uv, inflate=0, **kw):
    c = {"origin": origin, "size": size, "uv": uv}
    if inflate:
        c["inflate"] = inflate
    c.update(kw)
    return c


def survivor_client():
    """Our own player-shaped model with profession accessories.
    Texture layout: see tools/skins.py (128x64)."""
    bones = [
        {"name": "root", "pivot": [0, 0, 0]},
        {"name": "body", "parent": "root", "pivot": [0, 24, 0], "cubes": [
            cube([-4, 12, -2], [8, 12, 4], [16, 16]), cube([-4, 12, -2], [8, 12, 4], [16, 32], 0.25)]},
        {"name": "head", "parent": "body", "pivot": [0, 24, 0], "cubes": [cube([-4, 24, -4], [8, 8, 8], [0, 0])]},
        {"name": "hat", "parent": "head", "pivot": [0, 24, 0], "cubes": [cube([-4, 24, -4], [8, 8, 8], [32, 0], 0.5)]},
        {"name": "brim", "parent": "head", "pivot": [0, 30, 0], "cubes": [cube([-7, 29.5, -7], [14, 1, 14], [64, 0])]},
        {"name": "lamp", "parent": "head", "pivot": [0, 30, -5], "cubes": [cube([-1, 29, -5.6], [2, 2, 1], [116, 16])]},
        {"name": "chef", "parent": "head", "pivot": [0, 32, 0], "cubes": [
            cube([-4, 32, -4], [8, 5, 8], [64, 16], 0.25), cube([-5, 36.5, -5], [10, 3, 10], [64, 30])]},
        {"name": "backpack", "parent": "body", "pivot": [0, 18, 3], "cubes": [cube([-3, 13, 2.3], [6, 9, 3], [96, 16])]},
        {"name": "quiver", "parent": "body", "pivot": [0, 18, 3.5], "rotation": [0, 0, 32],
         "cubes": [cube([-1.5, 12, 2.3], [3, 10, 3], [64, 44])]},
        {"name": "rightArm", "parent": "body", "pivot": [-5, 22, 0], "cubes": [
            cube([-8, 12, -2], [4, 12, 4], [40, 16]), cube([-8, 12, -2], [4, 12, 4], [40, 32], 0.25)]},
        {"name": "rightItem", "parent": "rightArm", "pivot": [-6, 15, 1]},
        {"name": "medkit", "parent": "rightArm", "pivot": [-6, 12, 0], "cubes": [cube([-8.5, 7, -2], [5, 5, 4], [104, 30])]},
        {"name": "leftArm", "parent": "body", "pivot": [5, 22, 0], "cubes": [
            cube([4, 12, -2], [4, 12, 4], [32, 48]), cube([4, 12, -2], [4, 12, 4], [48, 48], 0.25)]},
        {"name": "rightLeg", "parent": "root", "pivot": [-1.9, 12, 0], "cubes": [
            cube([-3.9, 0, -2], [4, 12, 4], [0, 16]), cube([-3.9, 0, -2], [4, 12, 4], [0, 32], 0.25)]},
        {"name": "leftLeg", "parent": "root", "pivot": [1.9, 12, 0], "cubes": [
            cube([-0.1, 0, -2], [4, 12, 4], [16, 48]), cube([-0.1, 0, -2], [4, 12, 4], [0, 48], 0.25)]},
    ]
    w(RP / "models" / "entity" / "survivor.geo.json", {"format_version": "1.12.0", "minecraft:geometry": [{
        "description": {"identifier": "geometry.belowzero.survivor", "texture_width": 128, "texture_height": 64,
                        "visible_bounds_width": 2, "visible_bounds_height": 3, "visible_bounds_offset": [0, 1.5, 0]},
        "bones": bones}]})

    amp = "math.clamp(q.modified_move_speed * 2.5, 0, 1)"
    w(RP / "animations" / "survivor.animation.json", {"format_version": "1.8.0", "animations": {
        "animation.belowzero.survivor.look": {"loop": True, "bones": {
            "head": {"rotation": ["q.target_x_rotation", "q.target_y_rotation", 0]}}},
        "animation.belowzero.survivor.walk": {"loop": True, "anim_time_update": "q.modified_distance_moved", "bones": {
            "rightLeg": {"rotation": [f"math.cos(q.anim_time * 38.17) * 40 * {amp}", 0, 0]},
            "leftLeg": {"rotation": [f"math.cos(q.anim_time * 38.17 + 180) * 40 * {amp}", 0, 0]},
            "rightArm": {"rotation": [f"math.cos(q.anim_time * 38.17 + 180) * 30 * {amp}", 0, 0]},
            "leftArm": {"rotation": [f"math.cos(q.anim_time * 38.17) * 30 * {amp}", 0, 0]}}},
        "animation.belowzero.survivor.idle": {"loop": True, "bones": {
            "rightArm": {"rotation": ["math.sin(q.life_time * 70) * 3", 0, "math.cos(q.life_time * 50) * 2.5 + 2.5"]},
            "leftArm": {"rotation": ["-math.sin(q.life_time * 70) * 3", 0, "-math.cos(q.life_time * 50) * 2.5 - 2.5"]},
            "body": {"rotation": ["math.sin(q.life_time * 40) * 0.6", 0, 0]}}},
        "animation.belowzero.survivor.hold": {"loop": True, "bones": {"rightArm": {"rotation": [-18, 0, 0]}}},
    }})

    d = {
        "identifier": "belowzero:survivor",
        "materials": {"default": "entity_alphatest"},
        "textures": {f"s{i}": f"textures/entity/belowzero/survivor_{i // 2}_{i % 2}" for i in range(PROF_COUNT * 2)},
        "geometry": {"default": "geometry.belowzero.survivor"},
        "animations": {
            "look": "animation.belowzero.survivor.look",
            "walk": "animation.belowzero.survivor.walk",
            "idle": "animation.belowzero.survivor.idle",
            "hold": "animation.belowzero.survivor.hold",
        },
        "scripts": {"animate": ["look", "walk", "idle", {"hold": "q.is_item_equipped"}]},
        "render_controllers": ["controller.render.belowzero.survivor"],
        "enable_attachables": True,
        "spawn_egg": {"base_color": "#5a4a3a", "overlay_color": "#e8c547"},
    }
    w(RP / "entity" / "survivor.entity.json", {"format_version": "1.10.0", "minecraft:client_entity": {"description": d}})
    prof = "q.property('belowzero:prof')"
    w(RP / "render_controllers" / "survivor.render_controllers.json", {
        "format_version": "1.8.0",
        "render_controllers": {"controller.render.belowzero.survivor": {
            "arrays": {"textures": {"Array.skins": [f"Texture.s{i}" for i in range(PROF_COUNT * 2)]}},
            "geometry": "Geometry.default",
            "materials": [{"*": "Material.default"}],
            "textures": [f"Array.skins[{prof} * 2 + q.property('belowzero:look')]"],
            "part_visibility": [
                {"*": True},
                {"brim": f"{prof} == 0"},
                {"lamp": f"{prof} == 2 || {prof} == 8"},
                {"medkit": f"{prof} == 3"},
                {"backpack": f"{prof} == 4"},
                {"chef": f"{prof} == 9"},
                {"quiver": f"{prof} == 10"},
            ],
        }}})


# ------------------------------------------------------------------ rover
def rover():
    """Exploration Rover: a sealed, fuelled vehicle for the surface.
    The script (scripts/rover.js) handles fuel, the cabin and the menu."""
    out = {
        "format_version": "1.21.90",
        "minecraft:entity": {
            "description": {"identifier": "belowzero:rover", "is_spawnable": False, "is_summonable": True},
            "component_groups": {
                "belowzero:fueled": {"minecraft:movement": {"value": 0.42}},
                "belowzero:empty": {"minecraft:movement": {"value": 0.0}},
            },
            "components": {
                "minecraft:type_family": {"family": ["rover", "vehicle", "inanimate"]},
                "minecraft:health": {"value": 80, "max": 80},
                "minecraft:collision_box": {"width": 1.8, "height": 1.7},
                "minecraft:physics": {},
                "minecraft:pushable": {"is_pushable": False, "is_pushable_by_piston": True},
                "minecraft:knockback_resistance": {"value": 1.0},
                "minecraft:movement.basic": {},
                "minecraft:input_ground_controlled": {},
                "minecraft:variable_max_auto_step": {"base_value": 1.0625, "controlled_value": 1.0625,
                                                     "jump_prevented_value": 1.0625},
                "minecraft:rideable": {
                    "seat_count": 1, "family_types": ["player"], "interact_text": "action.interact.ride.boat",
                    "crouching_skip_interact": True, "pull_in_entities": False,
                    "seats": {"position": [0, 0.5, 0.15]},
                },
                "minecraft:breathable": {"total_supply": 15, "suffocate_time": 0, "breathes_water": True},
                "minecraft:damage_sensor": {"triggers": [
                    {"cause": "fall", "deals_damage": "no"},
                    {"cause": "suffocation", "deals_damage": "no"},
                    {"cause": "drowning", "deals_damage": "no"},
                ]},
                "minecraft:fire_immune": {},
                "minecraft:persistent": {},
                "minecraft:nameable": {},
                "minecraft:loot": {"table": "loot_tables/entities/rover.json"},
                "minecraft:conditional_bandwidth_optimization": {},
            },
            "events": {
                "minecraft:entity_spawned": {"add": {"component_groups": ["belowzero:empty"]}},
                "belowzero:fuel_on": {"remove": {"component_groups": ["belowzero:empty"]},
                                      "add": {"component_groups": ["belowzero:fueled"]}},
                "belowzero:fuel_off": {"remove": {"component_groups": ["belowzero:fueled"]},
                                       "add": {"component_groups": ["belowzero:empty"]}},
            },
        },
    }
    w(BP / "entities" / "rover.json", out)
    w(BP / "loot_tables" / "entities" / "rover.json", {"pools": [
        {"rolls": 1, "entries": [{"type": "item", "name": "belowzero:machine_frame", "weight": 1,
                                  "functions": [{"function": "set_count", "count": {"min": 1, "max": 2}}]}]},
        {"rolls": 1, "entries": [{"type": "item", "name": "minecraft:iron_ingot", "weight": 1,
                                  "functions": [{"function": "set_count", "count": {"min": 6, "max": 12}}]}]},
    ]})

    def wheel(name, x, z):
        return {"name": name, "parent": "root", "pivot": [x + 2, 5, z + 5],
                "cubes": [cube([x, 0, z], [4, 10, 10], [64, 72])]}
    bones = [
        {"name": "root", "pivot": [0, 0, 0]},
        {"name": "chassis", "parent": "root", "pivot": [0, 4, 0], "cubes": [cube([-12, 4, -16], [24, 6, 32], [0, 0])]},
        {"name": "cabin", "parent": "chassis", "pivot": [0, 10, 0], "cubes": [cube([-10, 10, -6], [20, 16, 16], [0, 38])]},
        {"name": "hood", "parent": "chassis", "pivot": [0, 10, -11], "cubes": [cube([-10, 10, -16], [20, 4, 10], [0, 72])]},
        {"name": "tank", "parent": "chassis", "pivot": [0, 10, 13], "cubes": [cube([-8, 10, 10], [16, 8, 6], [0, 86])]},
        {"name": "antenna", "parent": "cabin", "pivot": [8, 26, 7], "cubes": [cube([7.5, 26, 6.5], [1, 14, 1], [96, 72])]},
        wheel("wheel_fl", -16, -15), wheel("wheel_fr", 12, -15), wheel("wheel_bl", -16, 5), wheel("wheel_br", 12, 5),
    ]
    w(RP / "models" / "entity" / "rover.geo.json", {"format_version": "1.12.0", "minecraft:geometry": [{
        "description": {"identifier": "geometry.belowzero.rover", "texture_width": 128, "texture_height": 128,
                        "visible_bounds_width": 4, "visible_bounds_height": 3, "visible_bounds_offset": [0, 1.2, 0]},
        "bones": bones}]})
    spin = "-q.modified_distance_moved * 60"
    w(RP / "animations" / "rover.animation.json", {"format_version": "1.8.0", "animations": {
        "animation.belowzero.rover.drive": {"loop": True, "bones": {
            **{wb: {"rotation": [spin, 0, 0]} for wb in ("wheel_fl", "wheel_fr", "wheel_bl", "wheel_br")},
            "chassis": {"position": [0, "math.sin(q.modified_distance_moved * 120) * 0.3 * math.clamp(q.modified_move_speed * 4, 0, 1)", 0]},
            "antenna": {"rotation": ["math.sin(q.life_time * 200) * 4 * math.clamp(q.modified_move_speed * 4, 0, 1)", 0, 0]},
        }},
    }})
    w(RP / "entity" / "rover.entity.json", {"format_version": "1.10.0", "minecraft:client_entity": {"description": {
        "identifier": "belowzero:rover",
        "materials": {"default": "entity_alphatest"},
        "textures": {"default": "textures/entity/belowzero/rover"},
        "geometry": {"default": "geometry.belowzero.rover"},
        "animations": {"drive": "animation.belowzero.rover.drive"},
        "scripts": {"animate": ["drive"]},
        "render_controllers": ["controller.render.default"],
    }}})


# ------------------------------------------------------- machine storage
def machine_inv():
    """Invisible container that sits inside a container machine. Tapping the
    machine opens its live inventory; scripts/power/containers.js runs it."""
    w(BP / "entities" / "machine_inv.json", {"format_version": "1.21.90", "minecraft:entity": {
        "description": {"identifier": "belowzero:machine_inv", "is_spawnable": False, "is_summonable": True},
        "components": {
            "minecraft:type_family": {"family": ["bz_machine_inv", "inanimate"]},
            "minecraft:inventory": {"container_type": "container", "inventory_size": 27, "private": False},
            "minecraft:collision_box": {"width": 1.02, "height": 1.02},
            "minecraft:physics": {"has_gravity": False, "has_collision": False},
            "minecraft:pushable": {"is_pushable": False, "is_pushable_by_piston": False},
            "minecraft:knockback_resistance": {"value": 1.0},
            "minecraft:damage_sensor": {"triggers": [{"cause": "all", "deals_damage": "no"}]},
            "minecraft:health": {"value": 20, "max": 20},
            "minecraft:fire_immune": True,
            "minecraft:persistent": {},
            "minecraft:nameable": {"always_show": False, "allow_name_tag_renaming": False},
            "minecraft:loot": {"table": "loot_tables/empty.json"},
        }}})
    w(RP / "models" / "entity" / "empty.geo.json", {"format_version": "1.12.0", "minecraft:geometry": [{
        "description": {"identifier": "geometry.belowzero.empty", "texture_width": 16, "texture_height": 16},
        "bones": [{"name": "root", "pivot": [0, 0, 0]}]}]})
    w(RP / "entity" / "machine_inv.entity.json", {"format_version": "1.10.0", "minecraft:client_entity": {"description": {
        "identifier": "belowzero:machine_inv",
        "materials": {"default": "entity_alphatest"},
        "textures": {"default": "textures/entity/belowzero/rover"},
        "geometry": {"default": "geometry.belowzero.empty"},
        "render_controllers": ["controller.render.default"]}}})


# ---------------------------------------------------------------- corpses
CORPSE_KINDS = 4  # civilian, soldier, hazmat, scientist (scripts/world/corpses.js)


def corpse():
    """Remains of the people who did not make it. They lie where they fell;
    tap one to search it, hit it to bury it (its pockets spill out)."""
    w(BP / "entities" / "corpse.json", {"format_version": "1.21.90", "minecraft:entity": {
        "description": {"identifier": "belowzero:corpse", "is_spawnable": False, "is_summonable": True,
                        "properties": {"belowzero:skin": {"type": "int", "range": [0, PROF_COUNT * 2 - 1],
                                                          "default": 0, "client_sync": True}}},
        "components": {
            "minecraft:type_family": {"family": ["bz_corpse", "inanimate"]},
            "minecraft:inventory": {"container_type": "container", "inventory_size": 27, "private": False},
            "minecraft:collision_box": {"width": 1.0, "height": 0.4},
            "minecraft:physics": {},
            "minecraft:pushable": {"is_pushable": False, "is_pushable_by_piston": True},
            "minecraft:knockback_resistance": {"value": 1.0},
            "minecraft:health": {"value": 6, "max": 6},
            "minecraft:damage_sensor": {"triggers": [
                {"cause": "fall", "deals_damage": "no"}, {"cause": "suffocation", "deals_damage": "no"},
                {"cause": "drowning", "deals_damage": "no"}, {"cause": "fire", "deals_damage": "no"},
                {"cause": "fire_tick", "deals_damage": "no"}, {"cause": "lava", "deals_damage": "no"}]},
            "minecraft:breathable": {"breathes_air": True, "breathes_water": True, "total_supply": 15, "suffocate_time": 0},
            "minecraft:persistent": {},
            "minecraft:loot": {"table": "loot_tables/entities/corpse.json"},
        }}})
    w(BP / "loot_tables" / "entities" / "corpse.json", {"pools": [
        {"rolls": 1, "entries": [{"type": "item", "name": "minecraft:bone", "weight": 1,
                                  "functions": [{"function": "set_count", "count": {"min": 1, "max": 3}}]}]}]})
    w(RP / "animations" / "corpse.animation.json", {"format_version": "1.8.0", "animations": {
        "animation.belowzero.corpse.lie": {"loop": True, "bones": {
            "root": {"rotation": [-90, 0, 0], "position": [0, 2, 0]},
            "head": {"rotation": [0, "math.mod(q.property('belowzero:skin') * 37, 50) - 25", 0]},
            "rightArm": {"rotation": [0, 0, 22]}, "leftArm": {"rotation": [0, 0, -40]},
            "rightLeg": {"rotation": [0, 0, 8]}, "leftLeg": {"rotation": [0, 0, -5]}}}}})
    w(RP / "entity" / "corpse.entity.json", {"format_version": "1.10.0", "minecraft:client_entity": {"description": {
        "identifier": "belowzero:corpse",
        "materials": {"default": "entity_alphatest"},
        "textures": {f"s{i}": f"textures/entity/belowzero/survivor_{i // 2}_{i % 2}" for i in range(PROF_COUNT * 2)},
        "geometry": {"default": "geometry.belowzero.survivor"},
        "animations": {"lie": "animation.belowzero.corpse.lie"},
        "scripts": {"animate": ["lie"]},
        "render_controllers": ["controller.render.belowzero.corpse"]}}})
    w(RP / "render_controllers" / "corpse.render_controllers.json", {
        "format_version": "1.8.0",
        "render_controllers": {"controller.render.belowzero.corpse": {
            "arrays": {"textures": {"Array.skins": [f"Texture.s{i}" for i in range(PROF_COUNT * 2)]}},
            "geometry": "Geometry.default",
            "materials": [{"*": "Material.default"}],
            "textures": ["Array.skins[q.property('belowzero:skin')]"],
            "overlay_color": {"r": 0.32, "g": 0.34, "b": 0.3, "a": 0.55},
            "part_visibility": [{"*": True}, {"brim": False}, {"lamp": False}, {"medkit": False},
                                {"backpack": False}, {"chef": False}, {"quiver": False}],
        }}})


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
    w(BP / "loot_tables" / "empty.json", {"pools": []})
    w(BP / "loot_tables" / "blocks" / "uranium_ore.json", {"pools": [
        pool("belowzero:uranium_chunk", 1, 2),
    ]})


if __name__ == "__main__":
    ghoul()
    crawler()
    survivor()
    rover()
    machine_inv()
    corpse()
    spawns_and_loot()
    print("entities generated")
