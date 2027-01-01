"""Pictures made from the game's own models: inventory icons, currency, medals, app icon, loading art and store art.

Loading and store art are Blender renders of the game's scene, not screenshots. Store listings must use real captures as screenshots.
"""

import math
import random
import re
import sys
from concurrent.futures import ProcessPoolExecutor

import bpy
import numpy as np
from mathutils import Vector
from PIL import Image

import kit
import products
from common import ART, BUILD, ROOT, font
from kit import Kit
from products import light_scene

UI = ART.parent / "Resources" / "UI"
STORE = ROOT.parent / "store" / "graphics"


def shoot(path, target, dist, res, samples=48, **kw):
    light_scene(target, dist, res=res, samples=samples, **kw)
    path.parent.mkdir(parents=True, exist_ok=True)
    bpy.context.scene.render.filepath = str(path)
    bpy.ops.render.render(write_still=True)


def trim(path, size, pad=0.04, colors=False):
    """Crops to the subject, centres it and writes a square icon."""
    im = Image.open(path).convert("RGBA")
    x0, y0, x1, y1 = im.getchannel("A").point(lambda v: 255 if v > 8 else 0).getbbox()
    side = max(x1 - x0, y1 - y0) * (1 + 2 * pad)
    cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
    im = im.transform((size, size), Image.EXTENT, (cx - side / 2, cy - side / 2, cx + side / 2, cy + side / 2), Image.BICUBIC)
    im.save(path, optimize=True)


def clean(ob, name, color, metallic, rough, **more):
    """Icons are seen tiny, so wear and scratches would only read as noise: swap in a plain material."""
    m = bpy.data.materials.new(name + "_clean")
    m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    rgb = [(int(color[i : i + 2], 16) / 255) ** 2.2 for i in (1, 3, 5)]
    for key, v in {"Base Color": (*rgb, 1), "Metallic": metallic, "Roughness": rough, **more}.items():
        b.inputs[key].default_value = v
    for s in ob.material_slots:
        if s.material.name.split(".")[0] == name:
            s.material = m


GOLD = ("gold", "#ffcb55", 1.0, 0.17)


def product(name):
    path = UI / "Products" / f"{name}.png"
    path.parent.mkdir(parents=True, exist_ok=True)
    kit.reset()
    products.render(name, path, 384, 40)
    trim(path, 256)


def currency_gem():
    kit.reset()
    k = Kit("gem")
    # an emerald in a round step cut, tall enough to read as a gem at 32 px
    prof = [(0, -1.15), (0.55, -0.55), (1.0, 0.0), (1.0, 0.09), (0.80, 0.34), (0.56, 0.46), (0, 0.46)]
    k.lathe(prof, (0, 0, 0), "gem_green", seg=8, angle=0)
    ob = k.join(ground=False)
    clean(ob, "gem_green", "#0fc98a", 0.55, 0.12, **{"Emission Color": (0.0, 0.32, 0.17, 1), "Emission Strength": 0.35})
    path = UI / "Art" / "gem.png"
    shoot(path, (0, 0, -0.003), 0.062, 512, 64, el=24, az=-22, ambient=0.8)
    trim(path, 192)


def currency_cash():
    kit.reset()
    k = Kit("cash")
    for i, (dx, yaw) in enumerate(((0.0, 4), (0.3, -5), (-0.2, 2))):
        z = i * 1.5
        k.box((15, 6.8, 1.4), (dx, 0, z + 0.7), "banknote", (0, 0, yaw), bevel=0.12)
        k.box((3.0, 6.95, 1.5), (dx, 0, z + 0.7), "paper", (0, 0, yaw), bevel=0.1)
        for s in (-1, 1):
            k.cyl(1.5, 0.04, (dx + s * 4.6, 0, z + 1.41), "leaf", seg=28)
    for x, y, n in ((6.2, -6.0, 5), (2.4, -7.0, 3), (9.4, -4.0, 2)):
        for i in range(n):
            k.cyl(1.75, 0.34, (x + 0.08 * (i % 2), y, 0.18 + 0.36 * i), "gold", seg=48, bevel=0.06)
    clean(k.join(), *GOLD)
    path = UI / "Art" / "cash.png"
    shoot(path, (0.01, -0.01, 0.02), 0.62, 512, 64, el=30, az=-24)
    trim(path, 192)


def bundle(k, x, y, z, yaw):
    k.box((15, 6.8, 1.4), (x, y, z + 0.7), "banknote", (0, 0, yaw), bevel=0.12)
    k.box((3.0, 6.95, 1.5), (x, y, z + 0.7), "paper", (0, 0, yaw), bevel=0.1)


def pack(name):
    """Store pictures show about how much is inside, from a handful of gems to a full chest."""
    kit.reset()
    k = Kit(name)
    r = random.Random(name)
    prof = [(0, -1.15), (0.55, -0.55), (1.0, 0.0), (1.0, 0.09), (0.80, 0.34), (0.56, 0.46), (0, 0.46)]

    def gem(x, y, z, s):
        k.lathe([(a * s, b * s) for a, b in prof], (x, y, z), "gem_green", (r.uniform(35, 75), r.uniform(-20, 20), r.uniform(0, 360)), seg=8)

    def pile(cx, cy, z, width, depth, layers, s):
        for layer in range(layers):
            f = 1 - layer / layers
            nx, ny = max(1, round(width * f / (2.0 * s))), max(1, round(depth * f / (2.0 * s)))
            for i in range(nx):
                for j in range(ny):
                    gem(cx + (i - (nx - 1) / 2) * 2.0 * s + r.uniform(-0.25, 0.25) * s, cy + (j - (ny - 1) / 2) * 2.0 * s + r.uniform(-0.25, 0.25) * s, z + (0.75 + layer * 1.15) * s, s)

    def coins(places):
        for x, y, n in places:
            for i in range(n):
                k.cyl(1.75, 0.34, (x + 0.08 * (i % 2), y, 0.18 + 0.36 * i), "gold", seg=48, bevel=0.06)

    size, look = 0.62, (0, 0, 0.025)
    if name == "starter_pack":
        bundle(k, 0, 2.5, 0, 6)
        for x, y in ((-5.2, -4.2), (-0.8, -5.2), (3.6, -4.4)):
            gem(x, y, 1.7, 2.1)
        coins([(8.4, -3.4, 4)])
    elif name == "welcome_bundle":
        for i, (dx, yaw) in enumerate(((0, 4), (0.3, -5), (-0.2, 2), (0.1, -3))):
            bundle(k, dx, 3.5, i * 1.5, yaw)
        for x, y in ((-7.0, -3.8), (-2.8, -5.0), (1.6, -5.2), (-4.8, -8.4), (0, -9.0)):
            gem(x, y, 1.7, 2.1)
        coins([(6.8, -4.0, 6), (10.2, -2.2, 3), (7.6, -8.0, 2)])
        size = 0.72
    elif name == "value_pack":
        pile(0, 0, 0, 13, 9, 2, 2.4)
        size = 0.5
    elif name == "mega_pack":
        for sx, sy, x, y in ((20, 0.9, 0, -6.5), (20, 0.9, 0, 6.5), (0.9, 12.2, -9.6, 0), (0.9, 12.2, 9.6, 0)):
            k.box((sx, sy, 5), (x, y, 2.5), "mahogany", bevel=0.15)
        k.box((19, 13, 0.6), (0, 0, 0.3), "mahogany")
        k.sphere(0.9, (0, -7.4, 2.6), "gold", seg=32, rings=20)
        pile(0, 0, 2.6, 17, 11, 3, 2.1)
        size = 0.78
    else:
        for sx, sy, x, y in ((24, 1, 0, -7), (24, 1, 0, 7), (1, 13, -11.5, 0), (1, 13, 11.5, 0)):
            k.box((sx, sy, 9), (x, y, 4.5), "mahogany", bevel=0.15)
        k.box((23, 14, 0.6), (0, 0, 0.3), "mahogany")
        k.box((24, 1.2, 14), (0, 9.6, 14.2), "mahogany", (-14, 0, 0), bevel=0.3)
        for x in (-8.2, 8.2):
            k.box((1.6, 0.4, 9.2), (x, -7.6, 4.6), "gold", bevel=0.1)
            k.box((1.6, 0.4, 14.2), (x, 8.9, 14.1), "gold", (-14, 0, 0), bevel=0.1)
        k.box((3.2, 0.7, 3.4), (0, -7.7, 6.6), "gold", bevel=0.2)
        pile(0, 0, 6.2, 21, 12, 4, 2.2)
        coins([(-9, -11, 3), (-5.2, -12, 5), (6, -11.4, 4), (9.8, -10.4, 2)])
        for x, y in ((-1.5, -11.6), (2.4, -12.4)):
            gem(x, y, 1.6, 2.0)
        size, look = 1.12, (0, 0, 0.075)
    ob = k.join(ground=False)
    clean(ob, *GOLD)
    clean(ob, "gem_green", "#0fc98a", 0.55, 0.12, **{"Emission Color": (0.0, 0.32, 0.17, 1), "Emission Strength": 0.35})
    path = UI / "Art" / f"{name}.png"
    shoot(path, look, size, 512, 64, el=28, az=-24, ambient=0.8)
    trim(path, 256, 0.02)


def medal(name, mat):
    kit.reset()
    k = Kit("medal")
    prof = [(0, 0), (4.6, 0), (4.95, 0.18), (5.0, 0.4), (4.95, 0.62), (4.6, 0.78), (4.25, 0.72), (4.05, 0.5), (0, 0.5)]
    k.lathe(prof, (0, 0, 0), mat, (90, 0, 0), seg=96)
    for i in range(40):
        a = 2 * math.pi * i / 40
        k.sphere(0.13, (4.45 * math.cos(a), -0.76, 4.45 * math.sin(a)), mat, seg=10, rings=6)
    clean(k.join(ground=False), *(GOLD if mat == "gold" else (mat, "#59635f", 1.0, 0.42)))
    path = UI / "Art" / f"medal_{name}.png"
    shoot(path, (0, 0, 0), 0.42, 512, 48, az=0, el=0, ambient=1.1)
    trim(path, 224, 0.01)


def emblem(k):
    """Three gold balls on a wall bracket, the pawnbroker's sign."""
    balls = [(-3.35, 0, 3.0), (3.35, 0, 3.0), (0, 0, -2.6)]
    for x, y, z in balls:
        k.sphere(2.75, (x, y, z), "gold", seg=64, rings=40)
        k.cyl(0.62, 0.5, (x, y, z + 2.85), "gold", seg=32, bevel=0.1)
    k.tube(smooth([(-3.35, 0, 5.9), (-3.3, 0, 7.5), (-1.9, 0, 8.3), (0, 0, 7.9), (1.9, 0, 8.3), (3.3, 0, 7.5), (3.35, 0, 5.9)]), 0.36, "gold", 16)
    k.tube([(0, 0, 0.3), (0, 0, 4.0), (0, 0, 8.0)], 0.32, "gold", 16)
    k.torus(1.0, 0.32, (0, 0, 9.2), "gold", (90, 0, 0), seg=48, rseg=16)


def smooth(p):
    return kit.smooth_curve(p, 8)


def app_icon():
    kit.reset()
    k = Kit("emblem")
    emblem(k)
    ob = k.join(ground=False)
    clean(ob, *GOLD)
    pts = np.array([v.co for v in ob.data.vertices])
    c = (pts.min(0) + pts.max(0)) / 2
    raw = BUILD / "emblem.png"
    shoot(raw, c, 0.62, 1024, 96, az=-10, el=4, ambient=0.9)
    im = Image.open(raw).convert("RGBA")
    im = im.crop(im.getchannel("A").getbbox())
    y, x = np.mgrid[0:1024, 0:1024] / 1023
    glow = np.exp(-(((x - 0.42) / 0.52) ** 2 + ((y - 0.36) / 0.52) ** 2))[..., None]
    bg = np.array([12, 32, 27]) * (1 - glow) + np.array([38, 104, 82]) * glow
    bg = Image.fromarray(np.clip(bg + np.random.default_rng(1).uniform(-1.2, 1.2, (1024, 1024, 1)), 0, 255).astype(np.uint8)).convert("RGBA")

    def place(height, canvas):
        w = round(im.width * height / im.height)
        e = im.resize((w, height), Image.LANCZOS)
        out = canvas.copy()
        out.alpha_composite(e, ((1024 - w) // 2, (1024 - height) // 2))
        return out

    out = ART / "AppIcon"
    out.mkdir(parents=True, exist_ok=True)
    full = place(760, bg)
    full.convert("RGB").save(out / "icon_1024.png", optimize=True)
    # Android adaptive icon: the launcher masks everything outside the middle two thirds
    place(560, Image.new("RGBA", (1024, 1024), (0, 0, 0, 0))).resize((432, 432), Image.LANCZOS).save(out / "adaptive_foreground.png", optimize=True)
    bg.convert("RGB").resize((432, 432), Image.LANCZOS).save(out / "adaptive_background.png", optimize=True)
    im.resize((round(im.width * 384 / im.height), 384), Image.LANCZOS).save(UI / "Art" / "emblem.png", optimize=True)
    STORE.mkdir(parents=True, exist_ok=True)
    full.convert("RGB").resize((512, 512), Image.LANCZOS).save(STORE / "play_icon_512.png", optimize=True)


def load_character(cid, clip=None, seconds=0.0, at=(0, 0, 0), yaw=0, face=()):
    """Loads the exported FBX with its shipped textures, so the picture shows exactly what the game ships."""
    before = set(bpy.data.objects)
    old = set(bpy.data.actions)
    bpy.ops.import_scene.fbx(filepath=str(ART / "Models" / "Characters" / f"{cid}.fbx"))
    new = [o for o in bpy.data.objects if o not in before]
    arm = next(o for o in new if o.type == "ARMATURE")
    m = bpy.data.materials.new(cid)
    m.use_nodes = True
    nt, b = m.node_tree, m.node_tree.nodes["Principled BSDF"]

    def tex(suffix, color):
        n = nt.nodes.new("ShaderNodeTexImage")
        n.image = bpy.data.images.load(str(ART / "Textures" / "Characters" / f"{cid}_{suffix}"))
        n.image.colorspace_settings.name = "sRGB" if color else "Non-Color"
        return n

    nt.links.new(tex("A.jpg", True).outputs[0], b.inputs["Base Color"])
    nm = nt.nodes.new("ShaderNodeNormalMap")
    nt.links.new(tex("N.jpg", False).outputs[0], nm.inputs["Color"])
    nt.links.new(nm.outputs[0], b.inputs["Normal"])
    mask, inv = tex("M.png", False), nt.nodes.new("ShaderNodeInvert")
    sep = nt.nodes.new("ShaderNodeSeparateColor")
    nt.links.new(mask.outputs[0], sep.inputs[0])
    nt.links.new(sep.outputs[0], b.inputs["Metallic"])
    nt.links.new(mask.outputs[1], inv.inputs["Color"])
    nt.links.new(inv.outputs[0], b.inputs["Roughness"])
    for o in new:
        if o.type != "MESH":
            continue
        if o.name.split(".")[0].endswith("LOD1"):
            bpy.data.objects.remove(o)
            continue
        o.data.materials.clear()
        o.data.materials.append(m)
        o.data.shape_keys.animation_data_clear()
        for key, v in face:
            o.data.shape_keys.key_blocks[key].value = v
    act = next((a for a in bpy.data.actions if a not in old and re.sub(r"\.\d+$", "", a.name).endswith(f"|{clip}") and not a.name.startswith("Key")), None)
    if act:
        arm.animation_data.action = act
        if act.slots:
            arm.animation_data.action_slot = act.slots[0]
    # the clips key the armature object as well, so placement belongs on a parent (the game does the same)
    mover = bpy.data.objects.new(cid + "_mover", None)
    bpy.context.scene.collection.objects.link(mover)
    arm.parent = mover
    mover.location, mover.rotation_euler = at, (0, 0, math.radians(yaw))
    return mover


def portrait(cid):
    """Head and shoulders of a customer, for the list of regulars."""
    kit.reset()
    load_character(cid, "idle", 1.0, face=(("smile", 0.35),))
    bpy.context.scene.frame_set(31)
    deps = bpy.context.evaluated_depsgraph_get()
    top = max((o.matrix_world @ v.co).z for o in bpy.data.objects if o.type == "MESH" for v in o.evaluated_get(deps).data.vertices)
    path = UI / "People" / f"{cid}.png"
    shoot(path, (0, -0.02, top - 0.17), 0.95, 384, samples=40, az=12, el=3, lens=70, ambient=0.6)
    im = Image.open(path).convert("RGBA").resize((192, 192), Image.LANCZOS)
    im.save(path, optimize=True)


def lineup(path, w, h, samples):
    """Every customer in a row. Checks the exported files; also used as store art."""
    kit.reset()
    clips = [("c01", "idle", "smile"), ("c06", "wave", "smile"), ("c03", "arms_crossed", "worried"), ("c02", "think", "worried"), ("c09", "talk_point", "talk"), ("c08", "idle", "smile"), ("c05", "inspect", "surprised"), ("c10", "talk", "smile"), ("c07", "arms_crossed", "angry"), ("c04", "present", "smile")]
    for i, (c, clip, face) in enumerate(clips):
        load_character(c, clip, 1.0, ((i - 4.5) * 0.82, 0, 0), 0, ((face, 0.8),))
    light_scene((0, -0.1, 0.95), 12.5, az=0, el=5, lens=58, res=w, samples=samples, ambient=0.6)
    sc = bpy.context.scene
    sc.render.resolution_x, sc.render.resolution_y = w, h
    sc.frame_set(31)
    path.parent.mkdir(parents=True, exist_ok=True)
    sc.render.filepath = str(path)
    bpy.ops.render.render(write_still=True)


def key_art(orient, w, h, samples):
    import shop

    path = BUILD / f"key_{orient}.png"
    shop.preview("street", orient, path, samples=samples, height=h, width=w)
    dst = UI / "Art" / f"loading_{orient}.jpg"
    Image.open(path).convert("RGB").save(dst, quality=88)


def talk(orient, cid="c02"):
    """A customer at the counter, framed the way the game frames it beside or above the deal panel."""
    import shop

    frame = (0, 0.185, 1, 0.571) if orient == "portrait" else (0, 0.33, 0.519, 1)
    size = dict(height=720, width=332) if orient == "portrait" else dict(height=400, width=866)

    def person():
        at = shop.POINTS["customer"]
        load_character(cid, "talk", 1.0, (at[0] / 100, at[1] / 100, 0), 180, (("smile", 0.6),))
        bpy.context.scene.frame_set(31)

    shop.preview("negotiation", orient, BUILD / f"talk_{orient}.png", samples=24, frame=frame, before=person, **size)


def backdrop(view):
    """Pictures behind the draft store screens (store/drafts.py): the same shop, light and people as in the game, drawn by Blender."""
    import shop

    def person():
        at = shop.POINTS["customer"]
        load_character("c01", "talk", 1.0, (at[0] / 100, at[1] / 100, 0), 180, (("smile", 0.6),))
        bpy.context.scene.frame_set(31)

    deal = view == "negotiation"
    out = BUILD / "drafts"
    out.mkdir(parents=True, exist_ok=True)
    more = dict(frame=(0, 0.185, 1, 0.571), before=person, on_counter="headphones_studio") if deal else {}
    shop.preview(view, "portrait", out / f"{view}.png", samples=20, height=1170, width=540, **more)


def feature_graphic():
    """Play Store feature graphic, 1024 x 500, from the landscape key art."""
    im = Image.open(BUILD / "key_landscape.png").convert("RGB")
    s = 1024 / im.width
    im = im.resize((1024, round(im.height * s)), Image.LANCZOS)
    top = max(0, (im.height - 500) // 2)
    im = im.crop((0, top, 1024, top + 500)) if im.height >= 500 else im.resize((1024, 500), Image.LANCZOS)
    STORE.mkdir(parents=True, exist_ok=True)
    im.save(STORE / "play_feature_1024x500.png", optimize=True)


def _job(a):
    return globals()[a[0]](*a[1:])


SMALL = [("currency_gem",), ("currency_cash",), ("medal", "gold", "gold"), ("medal", "locked", "metal_black"), ("app_icon",)]
PEOPLE = [("portrait", f"c{i:02d}") for i in range(1, 11)]
PACKS = [("pack", n) for n in ("starter_pack", "value_pack", "mega_pack", "ultimate_pack", "welcome_bundle")]

if __name__ == "__main__":
    what = sys.argv[1]
    (UI / "Art").mkdir(parents=True, exist_ok=True)
    if what == "icons":
        with ProcessPoolExecutor(4) as ex:
            list(ex.map(_job, [("product", n) for n in sys.argv[2:]] or SMALL + PACKS + PEOPLE + [("product", n) for n in products.P]))
    elif what == "backdrop":
        backdrop(sys.argv[2])
    elif what == "small":
        with ProcessPoolExecutor(4) as ex:
            list(ex.map(_job, SMALL))
    elif what == "packs":
        with ProcessPoolExecutor(4) as ex:
            list(ex.map(_job, PACKS))
    elif what == "people":
        with ProcessPoolExecutor(4) as ex:
            list(ex.map(_job, PEOPLE))
    elif what == "key":
        key_art(*{"landscape": ("landscape", 2160, 1080, 40), "portrait": ("portrait", 1080, 2160, 40)}[sys.argv[2]])
    elif what == "talk":
        talk(sys.argv[2])
    elif what == "lineup":
        lineup(BUILD / "lineup.png", 2000, 640, 24)
    elif what == "store":
        feature_graphic()
