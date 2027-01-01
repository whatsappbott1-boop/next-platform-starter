"""The complete material list. Blender renders with it and Unity builds its URP materials from the exported JSON,
so both show the same thing. tile = centimetres covered by one texture repeat."""

import json

from common import ART, BUILD


def M(tex, color="#ffffff", tile=10.0, smooth=1.0, **kw):
    return dict(tex=tex, color=color, tile=tile, smooth=smooth, **kw)


MATERIALS = {
    # metals
    "gold": M("metal_polished", "#f6c763", 6), "gold_rose": M("metal_polished", "#e8a888", 6), "silver": M("metal_polished", "#e4e5e6", 6), "chrome": M("metal_polished", "#d3d8dd", 12, 1.08),
    "steel": M("metal_brushed", "#c9cdd2", 8), "alu_silver": M("metal_brushed", "#b8bcc2", 20, 0.95), "alu_dark": M("metal_brushed", "#4b4f56", 20, 0.95), "metal_black": M("metal_brushed", "#26272a", 14, 0.9),
    "brass": M("metal_aged", "#e0b05a", 14), "brass_bright": M("metal_polished", "#e9ba5f", 10), "bronze": M("metal_aged", "#8d7a55", 10, 0.7), "copper": M("metal_aged", "#cc7a50", 14), "iron_black": M("metal_aged", "#3a3836", 16, 0.8),
    # plastics, glass, paint, stone
    "plastic_black": M("plastic", "#17181b", 5), "plastic_dark": M("plastic", "#2d2f34", 5, 0.9), "plastic_white": M("plastic", "#ecebe7", 5, 1.1), "plastic_grey": M("plastic", "#85888e", 5),
    "rubber": M("plastic", "#161617", 3, 0.5), "glass_black": M("plastic", "#050608", 20, 1.7, normal=0.0), "paint_black": M("plastic", "#0f0f11", 10, 1.55), "paint_red": M("plastic", "#a51d1a", 10, 1.6),
    "paint_cream": M("plastic", "#e9dfc6", 10, 1.4), "paint_teal": M("plastic", "#1f6f73", 10, 1.4), "paint_blue": M("plastic", "#234f8e", 10, 1.4), "porcelain": M("plastic", "#f3f4f4", 10, 1.7),
    "pearl": M("plastic", "#f4ece2", 2, 1.6), "gem_red": M("plastic", "#74120f", 2, 1.75, normal=0.0), "gem_green": M("plastic", "#0d8a60", 2, 1.75, normal=0.0), "diamond": M("metal_polished", "#eef6ff", 2, 1.15, normal=0.0), "ivory": M("plastic", "#e7dcc0", 4, 1.2),
    # Dark on purpose: clear glass scatters no light, it only reflects. A pale colour would lie on the goods like milk.
    "glass": M("plastic", "#263033", 20, 1.75, alpha=0.07, normal=0.0), "flame": M("plastic", "#ffcf7a", 4, 1.0, emission=4.0),
    # leather, cloth, wood
    "leather_black": M("leather", "#1d1a19", 3), "leather_brown": M("leather", "#5f3620", 3), "leather_tan": M("leather", "#a56c3c", 3), "leather_green": M("leather", "#1f3b2c", 10),
    "velvet_green": M("velvet", "#1f4a35", 12), "velvet_red": M("velvet", "#6d1820", 12), "felt_black": M("velvet", "#17171a", 8),
    "walnut": M("wood_walnut", tile=40), "mahogany": M("wood_mahogany", tile=40), "spruce": M("wood_spruce", tile=22), "maple": M("wood_maple", tile=26), "ebony": M("wood_ebony", tile=16), "walnut_env": M("wood_walnut", tile=120),
    # room and street
    "floor": M("floor_planks", tile=140), "wallpaper": M("wallpaper", "#35584a", 60), "plaster_cream": M("plaster", "#d9cdb4", 200), "plaster_white": M("plaster", "#e9e5da", 200),
    "concrete": M("concrete", "#bdb9b2", 250), "brick": M("brick", tile=110), "asphalt": M("asphalt", tile=160), "cardboard": M("cardboard", tile=40), "rug": M("rug", tile=1),
    "paint_green": M("plastic", "#1d3a2c", 20, 1.0), "lamp_shade": M("fabric_weave", "#ffe2b0", 12, 1.0, emission=2.2), "lamp_bulb": M("plastic", "#fff1d6", 4, 1.0, emission=9.0),
    "leaf": M("leather", "#3f6b35", 6, 0.9), "terracotta": M("concrete", "#b5623c", 30), "paper": M("plaster", "#efe7d2", 20),
    "lamp_green": M("plastic", "#1c6b46", 12, 1.6, emission=0.35), "glass_shelf": M("plastic", "#cfe3e0", 20, 1.7, alpha=0.3, normal=0.0), "uv_glow": M("plastic", "#7a4dff", 4, 1.0, emission=6.0),
    "window_warm": M("plaster", "#ffbf73", 300, 1.0, emission=1.1), "awning_cream": M("fabric_weave", "#ece2c8", 12), "banknote": M("plaster", "#8fae8a", 6), "rug_flat": M("fabric_weave", "#6d2a2c", 14),
    "decals": M("decals", tile=1, emission=1.0, emission_map="decals_E"),
}


def export():
    out = ART / "Data" / "materials.json"
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps({"materials": [{"name": k, "alpha": 1.0, "normal": 1.0, "emission": 0.0, "emission_map": "", **v} for k, v in MATERIALS.items()]}, indent=1) + "\n")
    BUILD.mkdir(exist_ok=True)


if __name__ == "__main__":
    export()
    print(len(MATERIALS), "materials")
