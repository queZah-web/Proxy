#!/usr/bin/env python3
"""Generate packs/RP/ui/hud_screen.json: the BELOW ZERO survival HUD.

How it works
------------
Every second the script sends a title that starts with "bz:" followed by
a fixed-width data string. The vanilla title is hidden whenever its text
starts with "bz:", and our panel reads the same text and picks images
from it. Characters (index after "bz:"):

  0 O2 level      0-9,a  -> textures/ui/bz/bar_o2_<c>
  1 water level   0-9,a  -> bar_water_<c>
  2 food level    0-9,a  -> bar_food_<c>
  3 rad stage     0-4,q  -> icon_rad_<c>   (q = no geiger)
  4 temp state    0-4    -> icon_temp_<c>
  5 energy level  0-9,a or '-' (no grid nearby: row hidden)
  6 air quality   s,p,t  -> icon_air_<c>
  7-10  radiation text (4 chars)
  11-15 temperature text (5 chars)

Substrings are cut with JSON UI string ops: ('%.Ns' * #t) keeps the first
N characters, and subtracting the shorter prefix leaves the slice.
"""
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
P = 3  # len("bz:")


def cut(start, length):
    hi, lo = P + start + length, P + start
    return f"(('%.{hi}s' * #t) - ('%.{lo}s' * #t))"


TITLE = {"binding_name": "#hud_title_text_string", "binding_name_override": "#t", "binding_type": "global"}


def dyn_image(tex_prefix, start, size):
    return {
        "type": "image",
        "size": size,
        "texture": "#texture",
        "bindings": [TITLE, {"binding_type": "view",
                             "source_property_name": f"('textures/ui/bz/{tex_prefix}' + {cut(start, 1)})",
                             "target_property_name": "#texture"}],
    }


def static_icon(name):
    return {"type": "image", "size": [10, 10], "texture": f"textures/ui/bz/{name}"}


def label(start, length):
    return {
        "type": "label",
        "text": "#bz_val",
        "color": [0.92, 0.95, 0.92],
        "shadow": True,
        "size": ["default", 10],
        "bindings": [TITLE, {"binding_type": "view", "source_property_name": cut(start, length),
                             "target_property_name": "#bz_val"}],
    }


def spacer(w):
    return {"type": "panel", "size": [w, 10]}


def row(name, controls, extra_bindings=None):
    r = {"type": "stack_panel", "orientation": "horizontal", "size": [96, 11],
         "controls": [{f"{name}_{i}": c} for i, c in enumerate(controls)]}
    if extra_bindings:
        r["bindings"] = extra_bindings
    return {name: r}


def bar(stat, start):
    img = dyn_image(f"bar_{stat}_", start, [64, 8])
    img["offset"] = [0, 1]
    return {"type": "panel", "size": [64, 10], "controls": [{"bar": img}]}


rows = [
    row("o2", [static_icon("icon_o2"), spacer(2), bar("o2", 0), spacer(2), dyn_image("icon_air_", 6, [10, 10])]),
    row("water", [static_icon("icon_water"), spacer(2), bar("water", 1)]),
    row("food", [static_icon("icon_food"), spacer(2), bar("food", 2)]),
    row("rad", [dyn_image("icon_rad_", 3, [10, 10]), spacer(3), label(7, 4)]),
    row("temp", [dyn_image("icon_temp_", 4, [10, 10]), spacer(3), label(11, 5)]),
    row("energy", [static_icon("icon_energy"), spacer(2), bar("energy", 5)],
        [TITLE, {"binding_type": "view", "source_property_name": f"(not ({cut(5, 1)} = '-'))",
                 "target_property_name": "#visible"}]),
]

ui = {
    "namespace": "hud",

    # Hide the vanilla title (and its background) while it carries HUD data.
    "hud_title_text/title_frame": {
        "bindings": [
            {"binding_name": "#hud_title_text_string", "binding_name_override": "#bz_tt", "binding_type": "global"},
            {"binding_type": "view", "source_property_name": "((#bz_tt - 'bz:') = #bz_tt)",
             "target_property_name": "#visible"},
        ]
    },

    "root_panel": {
        "modifications": [
            {"array_name": "controls", "operation": "insert_back", "value": {"bz_hud@hud.bz_hud": {}}}
        ]
    },

    "bz_hud": {
        "type": "panel",
        "size": ["100%", "100%"],
        "layer": 5,
        "bindings": [TITLE, {"binding_type": "view", "source_property_name": "(not ((#t - 'bz:') = #t))",
                             "target_property_name": "#visible"}],
        "controls": [
            {"bz_bg": {
                "type": "image",
                "texture": "textures/ui/bz/panel",
                "anchor_from": "top_left", "anchor_to": "top_left",
                "offset": [2, 2],
                "size": ["100%sm + 8px", "100%sm + 8px"],
            }},
            {"bz_rows": {
                "type": "stack_panel",
                "orientation": "vertical",
                "anchor_from": "top_left", "anchor_to": "top_left",
                "offset": [6, 6],
                "size": [96, "100%c"],
                "controls": rows,
            }},
        ],
    },
}

out = ROOT / "packs" / "RP" / "ui" / "hud_screen.json"
out.parent.mkdir(parents=True, exist_ok=True)
out.write_text(json.dumps(ui, indent=2) + "\n")
print(f"wrote {out.relative_to(ROOT)}")
