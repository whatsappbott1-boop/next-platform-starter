"""Bakes the shop's light with Cycles, so the game needs no Unity light bake and looks the same after every import.

    bake.py [size] [samples]     lightmaps, ambient probes and reflections  ->  Art/Lighting, Art/Data/light.json
    bake.py check <view:orient>  redraws a view from the baked data only, the way the phone puts it together

Everything except the direct light of the `key` spot is baked; Unity adds that one in real time with shadows.
Upgrades do not darken what stands around them, because the player may not own them yet, but receive light and shadow themselves.
Light is stored per texel as "what a white surface would show", which is what Unity multiplies with the surface colour."""

import hashlib
import json
import math
import sys
import time
from pathlib import Path

import numpy as np

import kit
import shop
from common import ART, BUILD

import bpy  # noqa: E402
from mathutils import Vector  # noqa: E402

OUT = ART / "Lighting"
# 2^0.9 is the exposure of the reference renders.
EXPOSURE = 2**0.9
OUTSIDE = ("facade", "street", "up_signage", "storage_room", "up_storage")
CLEAR = ("window_glass",)
DENSITY = {"street": 0.5, "facade": 0.8, "storage_room": 0.7}
# Where the things without a lightmap stand in each view: customers and goods get the light of that point.
PROBES = {"counter": (0, 20, 135), "negotiation": (0, 24, 145), "inspection": (0, 92, 142), "display_left": (-335, -62, 120), "display_right": (335, -12, 115),
          "overview": (0, -40, 125), "bench": (-255, 300, 110), "office": (250, 290, 120), "storage": (0, 560, 110), "street": (60, -440, 120)}
ROOMS = {"inside": (0, 60, 150), "outside": (20, -560, 170)}


LAYOUT = Path(__file__).with_name("light_uv.npz")


def group(name):
    return "outside" if name.startswith(OUTSIDE) else "inside"


def upgrade_level(name):
    return int(name.rsplit("_", 1)[1]) if name.startswith("up_") else 0


def linear(hex_):
    return [(int(hex_[i : i + 2], 16) / 255) ** 2.2 for i in (1, 3, 5)]


# ------------------------------------------------------------------ second UV set


def fingerprint(me):
    n = len(me.loops)
    co, vi = np.empty(len(me.vertices) * 3, np.float32), np.empty(n, np.int32)
    me.vertices.foreach_get("co", co)
    me.loops.foreach_get("vertex_index", vi)
    return hashlib.md5(np.round(co, 4).tobytes() + vi.tobytes()).hexdigest()


def unwrap(objs, fresh=False):
    """Adds the UV layer "Light": one lightmap atlas per group. Blender packs a little differently on every run, so the layout is kept
    in light_uv.npz and used for both the bake and the export. A changed shop needs a new layout and with it a new bake."""
    mine = {n: o for n, o in objs.items() if n not in CLEAR}
    prints = {n: fingerprint(o.data) for n, o in mine.items()}
    if not fresh:
        saved = np.load(LAYOUT)
        changed = [n for n in mine if n not in saved or str(saved[n + ".print"]) != prints[n]]
        if changed:
            raise SystemExit(f"The shop has changed since the light was baked, run bake.py: {', '.join(changed)}")
        for n, o in mine.items():
            base = o.data.uv_layers[0]
            layer = o.data.uv_layers.new(name="Light", do_init=False)
            layer.uv.foreach_set("vector", saved[n].astype(np.float32) / 65535)
            o.data.uv_layers.active = base
            base.active_render = True
        return
    pack(objs)
    out = {}
    for n, o in mine.items():
        uv = o.data.uv_layers["Light"].uv
        a = np.empty(len(uv) * 2, np.float32)
        uv.foreach_get("vector", a)
        out[n], out[n + ".print"] = np.round(np.clip(a, 0, 1) * 65535).astype(np.uint16), prints[n]
        uv.foreach_set("vector", out[n].astype(np.float32) / 65535)
    np.savez_compressed(LAYOUT, **out)


def pack(objs):
    for g in ("inside", "outside"):
        mine = [o for n, o in objs.items() if group(n) == g and n not in CLEAR]
        bpy.ops.object.select_all(action="DESELECT")
        for o in mine:
            me = o.data
            base = me.uv_layers[0]
            layer = me.uv_layers.new(name="Light", do_init=False)
            me.uv_layers.active = layer
            base.active_render = True
            o.select_set(True)
        bpy.context.view_layer.objects.active = mine[0]
        bpy.ops.object.mode_set(mode="EDIT")
        bpy.ops.mesh.select_all(action="SELECT")
        bpy.ops.uv.smart_project(angle_limit=math.radians(66), island_margin=0, area_weight=0, correct_aspect=False, scale_to_bounds=False)
        bpy.ops.uv.select_all(action="SELECT")
        bpy.ops.uv.average_islands_scale()
        bpy.ops.object.mode_set(mode="OBJECT")
        for o in mine:
            if o.name in DENSITY:
                uv = o.data.uv_layers["Light"].uv
                a = np.empty(len(uv) * 2, np.float32)
                uv.foreach_get("vector", a)
                uv.foreach_set("vector", a * DENSITY[o.name])
        bpy.ops.object.mode_set(mode="EDIT")
        bpy.ops.uv.select_all(action="SELECT")
        bpy.ops.uv.pack_islands(rotate=True, margin_method="FRACTION", margin=2.2 / 2048)
        bpy.ops.object.mode_set(mode="OBJECT")
    for o in objs.values():
        if "Light" in o.data.uv_layers:
            o.data.uv_layers.active = o.data.uv_layers[0]


# ------------------------------------------------------------------ scene


def scene(samples, fresh=False):
    kit.reset()
    objs = shop.build_all()
    unwrap(objs, fresh)
    sc = bpy.context.scene
    sc.render.engine = "CYCLES"
    c = sc.cycles
    c.samples, c.max_bounces, c.diffuse_bounces, c.glossy_bounces, c.transparent_max_bounces = samples, 5, 5, 2, 12
    c.sample_clamp_indirect, c.caustics_reflective, c.caustics_refractive = 4, False, False
    c.use_adaptive_sampling = False
    w = bpy.data.worlds.new("w")
    sc.world = w
    w.use_nodes = True
    w.node_tree.nodes["Background"].inputs[0].default_value = (0.09, 0.14, 0.27, 1)
    lights = {}
    for l in shop.LIGHTS:
        d = bpy.data.lights.new(l["name"], "SPOT" if l["type"] == "spot" else "POINT")
        d.shadow_soft_size, d.color = 0.12, linear(l["color"])
        o = bpy.data.objects.new(l["name"], d)
        o.location = Vector(l["at"]) / 100
        if l["type"] == "spot":
            d.spot_size, d.spot_blend = math.radians(l["angle"]), 0.6
            o.rotation_euler = (Vector(l["look"]) - Vector(l["at"])).to_track_quat("-Z", "Y").to_euler()
        o.visible_camera = False
        sc.collection.objects.link(o)
        lights[l["name"]] = (d, l["watts"])
    glow = [(n, n.inputs["Emission Strength"].default_value) for m in bpy.data.materials if m.use_nodes for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED"]

    def only_key(on):
        for name, (d, watts) in lights.items():
            d.energy = watts if (name == "key") == on else 0
        w.node_tree.nodes["Background"].inputs[1].default_value = 0 if on else 0.9
        for n, e in glow:
            n.inputs["Emission Strength"].default_value = 0 if on else e

    return sc, objs, only_key


# ------------------------------------------------------------------ lightmaps


def spread(img, known, steps):
    """Fills empty texels from their neighbours, so that filtering and compression never pick up black."""
    img, known = img.copy(), known.copy()
    for _ in range(steps):
        acc, n = np.zeros_like(img), np.zeros(known.shape)
        for dy, dx in ((0, 1), (0, -1), (1, 0), (-1, 0), (1, 1), (1, -1), (-1, 1), (-1, -1)):
            k = np.roll(known, (dy, dx), (0, 1))
            acc += np.roll(img, (dy, dx), (0, 1)) * k[..., None]
            n += k
        fill = ~known & (n > 0)
        img[fill] = acc[fill] / n[fill][:, None]
        known |= fill
    return img


def smooth(img, known):
    """Edge-keeping filter against the remaining grain: neighbours count by how alike their brightness is."""
    lum = np.log(img.mean(2) + 0.02)
    acc, total = np.zeros_like(img), np.zeros(known.shape)
    for dy in range(-2, 3):
        for dx in range(-2, 3):
            k = np.roll(known, (dy, dx), (0, 1))
            w = k * np.exp(-(dx * dx + dy * dy) / 3.0 - ((np.roll(lum, (dy, dx), (0, 1)) - lum) / 0.16) ** 2)
            acc += np.roll(img, (dy, dx), (0, 1)) * w[..., None]
            total += w
    return np.where(known[..., None], acc / np.maximum(total, 1e-9)[..., None], img)


def denoise(img):
    """Blender's render denoiser on the finished map. It keeps shadow edges and removes the grain of a short bake."""
    n = img.shape[0]
    noisy = bpy.data.images.new("noisy", n, n, float_buffer=True)
    noisy.colorspace_settings.name = "Non-Color"
    px = np.ones((n, n, 4), np.float32)
    px[..., :3] = img
    noisy.pixels.foreach_set(px.ravel())
    noisy.update()
    sc = bpy.data.scenes.new("denoise")
    tree = sc.compositing_node_group = bpy.data.node_groups.new("denoise", "CompositorNodeTree")
    tree.interface.new_socket("Image", in_out="OUTPUT", socket_type="NodeSocketColor")
    source, clean, out = (tree.nodes.new(t) for t in ("CompositorNodeImage", "CompositorNodeDenoise", "NodeGroupOutput"))
    source.image = noisy
    tree.links.new(source.outputs[0], clean.inputs[0])
    tree.links.new(clean.outputs[0], out.inputs[0])
    sc.camera = bpy.data.objects.new("denoise", bpy.data.cameras.new("denoise"))
    sc.collection.objects.link(sc.camera)
    r = sc.render
    r.engine, sc.cycles.samples = "CYCLES", 1
    r.resolution_x = r.resolution_y = n
    r.image_settings.file_format, r.image_settings.color_depth = "OPEN_EXR", "32"
    r.filepath = str(BUILD / "denoised.exr")
    bpy.ops.render.render(write_still=True, scene=sc.name)
    bpy.data.scenes.remove(sc)
    return np.maximum(read(BUILD / "denoised.exr"), 0)


def read(path):
    i = bpy.data.images.load(str(path))
    a = np.empty(i.size[0] * i.size[1] * i.channels, np.float32)
    i.pixels.foreach_get(a)
    a = a.reshape(i.size[1], i.size[0], i.channels)[..., :3].copy()
    bpy.data.images.remove(i)
    return a


def bake_maps(sc, objs, only_key, sizes):
    images = {}
    for g, size in sizes.items():
        img = bpy.data.images.new("light_" + g, size, size, alpha=True, float_buffer=True)
        img.generated_color = (0, 0, 0, 0)
        images[g] = img
    result = {g: np.zeros((s, s, 3)) for g, s in sizes.items()}
    known = {g: np.zeros((s, s), bool) for g, s in sizes.items()}
    base = {n: o for n, o in objs.items() if upgrade_level(n) == 0}
    extra = {n: o for n, o in objs.items() if upgrade_level(n) > 0}
    for stage, targets in (("base", base), ("upgrades", extra)):
        for o in extra.values():
            o.hide_render = stage == "base"
        for g, img in images.items():
            mine = [o for n, o in targets.items() if group(n) == g and n not in CLEAR]
            for m in bpy.data.materials:
                if not m.use_nodes:
                    continue
                node = m.node_tree.nodes.get("bake") or m.node_tree.nodes.new("ShaderNodeTexImage")
                node.name, node.image = "bake", img
                m.node_tree.nodes.active = node
            for key in (False, True):
                only_key(key)
                bpy.ops.object.select_all(action="DESELECT")
                for o in mine:
                    o.select_set(True)
                bpy.context.view_layer.objects.active = mine[0]
                size = sizes[g]
                img.pixels.foreach_set(np.zeros(size * size * 4, np.float32))
                t = time.time()
                bpy.ops.object.bake(type="DIFFUSE", pass_filter={"INDIRECT"} if key else {"DIRECT", "INDIRECT"}, uv_layer="Light", use_clear=False, margin=0)
                a = np.empty(size * size * 4, np.float32)
                img.pixels.foreach_get(a)
                a = a.reshape(size, size, 4)
                hit = a[..., 3] > 0
                result[g][hit] += a[..., :3][hit]
                known[g] |= hit
                print(f"{stage} {g} key={key}: {hit.mean():.1%} of the map, {time.time() - t:.0f} s", flush=True)
    for o in extra.values():
        o.hide_render = False
    return {g: denoise(spread(smooth(result[g] * EXPOSURE, known[g]), known[g], 12)) for g in sizes}, known


def save_exr(name, img):
    h, w = img.shape[:2]
    i = bpy.data.images.new(name, w, h, alpha=False, float_buffer=True)
    a = np.ones((h, w, 4), np.float32)
    a[..., :3] = img
    i.pixels.foreach_set(a.ravel())
    st = bpy.context.scene.render.image_settings
    st.file_format, st.color_depth, st.exr_codec, st.color_mode = "OPEN_EXR", "16", "ZIP", "RGB"
    OUT.mkdir(parents=True, exist_ok=True)
    i.save_render(str(OUT / f"{name}.exr"))
    bpy.data.images.remove(i)


# ------------------------------------------------------------------ surroundings of a point


def panorama(sc, at, width, samples):
    """Light arriving from every direction, as rows from the top down and directions in Unity's axes."""
    cd = bpy.data.cameras.new("p")
    cd.type, cd.panorama_type, cd.clip_start = "PANO", "EQUIRECTANGULAR", 0.02
    co = bpy.data.objects.new("p", cd)
    co.location, co.rotation_euler = Vector(at) / 100, (math.pi / 2, 0, 0)  # looks along +Y
    sc.collection.objects.link(co)
    sc.camera = co
    r = sc.render
    r.resolution_x, r.resolution_y, r.resolution_percentage, r.filepath = width, width // 2, 100, str(BUILD / "pano.exr")
    r.image_settings.file_format, r.image_settings.color_depth, r.image_settings.color_mode = "OPEN_EXR", "32", "RGB"
    sc.cycles.samples, sc.cycles.use_denoising = samples, True
    bpy.ops.render.render(write_still=True)
    img = bpy.data.images.load(r.filepath)
    a = np.empty(width * width // 2 * img.channels, np.float32)
    img.pixels.foreach_get(a)
    a = a.reshape(width // 2, width, img.channels)[::-1, :, :3].astype(float)
    bpy.data.images.remove(img)
    bpy.data.objects.remove(co)
    return a


def directions(width):
    v, u = np.mgrid[0 : width // 2, 0:width]
    lat, lon = math.pi / 2 - (v + 0.5) / (width // 2) * math.pi, ((u + 0.5) / width - 0.5) * 2 * math.pi
    # Blender: the picture's centre is +Y, its right half +X.
    bx, by, bz = np.cos(lat) * np.sin(lon), np.cos(lat) * np.cos(lon), np.sin(lat)
    return np.stack([-bx, bz, -by], -1), np.cos(lat) * (math.pi / (width // 2)) * (2 * math.pi / width)


def ambient(points):
    """Nine coefficients per colour, in the order and scale of Unity's SphericalHarmonicsL2: the light a white surface facing n would
    show is c0 + c3 x + c1 y + c2 z + c4 xy + c5 yz + c6 (3zz - 1) + c7 xz + c8 (xx - yy). points: directions, radiance x solid angle."""
    d, e = points
    x, y, z = d.T
    k = [0.0795775, 0.159155, 0.159155, 0.159155, 0.298416, 0.298416, 0.0248680, 0.298416, 0.0746039]
    basis = [np.ones_like(x), y, z, x, x * y, y * z, 3 * z * z - 1, x * z, x * x - y * y]
    return np.stack([(e * b[:, None]).sum(0) * f for b, f in zip(basis, k)], 1)


def lamps(at, objs):
    """The baked lamps themselves are too small for the panorama; they are added exactly, with a shadow test."""
    dg = bpy.context.evaluated_depsgraph_get()
    p = Vector(at) / 100
    dirs, power = [], []
    for l in shop.LIGHTS:
        if l["name"] == "key":
            continue
        q = Vector(l["at"]) / 100
        v = q - p
        r = v.length
        v.normalize()
        hit, where, *_ = bpy.context.scene.ray_cast(dg, p, v, distance=r)
        glass = 0
        while hit and glass < 6:  # look through panes
            ob, index = _[2], _[1]
            m = ob.data.materials[ob.data.polygons[index].material_index].name if index < len(ob.data.polygons) else ""
            if m not in ("glass", "glass_shelf", "lamp_shade", "lamp_bulb"):
                break
            glass += 1
            start = where + v * 0.002
            hit, where, *_ = bpy.context.scene.ray_cast(dg, start, v, distance=max(0, (q - start).length))
        if hit:
            continue
        cone = 1.0
        if l["type"] == "spot":
            axis = (Vector(l["look"]) - Vector(l["at"])).normalized()
            cone = float((-v).dot(axis) > math.cos(math.radians(l["angle"]) / 2))
        # A point lamp of W watts sends W / 4 pi per steradian; Blender's lamps give W / (4 pi^2) radiance on white at 1 m.
        dirs.append([-v.x, v.z, -v.y])
        power.append(np.array(linear(l["color"])) * l["watts"] / (4 * math.pi) / (r * r) * cone)
    return np.array(dirs).reshape(-1, 3), np.array(power).reshape(-1, 3)


# ------------------------------------------------------------------ reflections

FACES = [lambda a, b: (np.ones_like(a), -b, -a), lambda a, b: (-np.ones_like(a), -b, a), lambda a, b: (a, np.ones_like(a), b),
         lambda a, b: (a, -np.ones_like(a), -b), lambda a, b: (a, -b, np.ones_like(a)), lambda a, b: (-a, -b, -np.ones_like(a))]
CUBE = 128
MIPS = 8


def bilinear(pano, d):
    h, w = pano.shape[:2]
    bx, by, bz = -d[..., 0], -d[..., 2], d[..., 1]
    u = (np.arctan2(bx, by) / (2 * math.pi) + 0.5) * w - 0.5
    v = (0.5 - np.arcsin(np.clip(bz, -1, 1)) / math.pi) * h - 0.5
    x0, y0 = np.floor(u).astype(int), np.floor(v).astype(int)
    fx, fy = (u - x0)[..., None], (v - y0)[..., None]
    p = lambda y, x: pano[np.clip(y, 0, h - 1), x % w]  # noqa: E731
    return (p(y0, x0) * (1 - fx) + p(y0, x0 + 1) * fx) * (1 - fy) + (p(y0 + 1, x0) * (1 - fx) + p(y0 + 1, x0 + 1) * fx) * fy


def reflection(pano):
    """Cube faces +X -X +Y -Y +Z -Z, each mip blurred for the roughness that URP reads from it (mip = 6 r (1.7 - 0.7 r))."""
    small = pano.reshape(pano.shape[0] // 4, 4, pano.shape[1] // 4, 4, 3).mean((1, 3))
    dirs, area = directions(small.shape[1])
    L, D, A = small.reshape(-1, 3), dirs.reshape(-1, 3), area.reshape(-1)
    data = []
    for mip in range(MIPS):
        n = CUBE >> mip
        t = min(1.0, mip / 6)
        rough = (1.7 - math.sqrt(max(0, 1.7**2 - 4 * 0.7 * t))) / 1.4
        c = (np.arange(n) + 0.5) / n * 2 - 1
        a, b = np.meshgrid(c, c)
        for f in FACES:
            d = np.stack(f(a, b), -1)
            d /= np.linalg.norm(d, axis=-1, keepdims=True)
            if mip == 0:
                rgb = bilinear(pano, d)
            else:
                a2 = max(rough**2, 0.02) ** 2
                cos = d.reshape(-1, 3) @ D.T
                # GGX around the mirror direction with n = v = r: the half vector's cosine is sqrt((1 + cos) / 2).
                h2 = (1 + cos) / 2
                w = np.maximum(cos, 0) * (a2 / (h2 * (a2 - 1) + 1) ** 2) * A
                rgb = (w @ L / w.sum(1, keepdims=True)).reshape(n, n, 3)
            data.append(np.concatenate([np.minimum(rgb, 60), np.ones((n, n, 1))], -1).astype("<f2").tobytes())
    return b"".join(data)


def self_test():
    d, area = directions(256)
    pts = lambda L: (d.reshape(-1, 3), L.reshape(-1, 3) * area.reshape(-1, 1))  # noqa: E731
    c = ambient(pts(np.ones((128, 256, 3))))
    assert np.allclose(c[0], [1] + [0] * 8, atol=2e-3), c[0]
    # A bright sky above: up must get all of it, down nothing, the sides half (exact answers for a half sphere).
    c = ambient(pts((d[..., 1:2] > 0) * np.ones(3)))[0]
    up = lambda x, y, z: c[0] + c[3] * x + c[1] * y + c[2] * z + c[4] * x * y + c[5] * y * z + c[6] * (3 * z * z - 1) + c[7] * x * z + c[8] * (x * x - y * y)  # noqa: E731
    assert abs(up(0, 1, 0) - 1) < 0.02 and abs(up(0, -1, 0)) < 0.02 and abs(up(1, 0, 0) - 0.5) < 0.01 and abs(up(0, 0, 1) - 0.5) < 0.01, (up(0, 1, 0), up(0, -1, 0), up(1, 0, 0))
    a, b = np.meshgrid([0.0], [0.0])
    axes = [np.stack(f(a, b), -1).ravel() for f in FACES]
    assert np.allclose(axes, [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]])
    assert np.allclose(bilinear(d.copy(), d), d, atol=1e-6), "panorama lookup"


def main(size=2048, samples=192):
    self_test()
    sc, objs, only_key = scene(samples, fresh=True)
    sizes = {"inside": size, "outside": size // 2}
    maps, known = bake_maps(sc, objs, only_key, sizes)
    for g, m in maps.items():
        print(g, "median", np.round(np.median(m[known[g]], 0), 3), "99%", np.round(np.percentile(m[known[g]], 99, 0), 2), flush=True)
        save_exr("light_" + g, m)
    only_key(False)
    for n, o in objs.items():
        o.hide_render = upgrade_level(n) > 0
        o.hide_viewport = o.hide_render
    probes = []
    for name, at in PROBES.items():
        pano = panorama(sc, at, 128, max(32, samples))
        d, area = directions(128)
        dl, pl = lamps(at, objs)
        e = np.concatenate([pano.reshape(-1, 3) * area.reshape(-1, 1), pl]) * EXPOSURE
        c = ambient((np.concatenate([d.reshape(-1, 3), dl]), e))
        probes.append(dict(id=name, sh=[round(float(v), 5) for v in c.ravel()]))
        print(f"probe {name}: {len(dl)} lamps in sight, mean light {np.round(c[:, 0], 3)}", flush=True)
    for room, at in ROOMS.items():
        pano = panorama(sc, at, 1024, max(32, samples // 2)) * EXPOSURE
        (OUT / f"reflection_{room}.bytes").write_bytes(reflection(pano))
    key = next(l for l in shop.LIGHTS if l["name"] == "key")
    maps = [dict(name="light_" + g, objects=sorted(n for n in objs if group(n) == g and n not in CLEAR)) for g in sizes]
    light = dict(maps=maps, exposure=round(EXPOSURE, 4), reflection_size=CUBE, reflection_mips=MIPS, key_intensity=round(key["watts"] / (4 * math.pi**2) * EXPOSURE, 4), probes=probes)
    (ART / "Data" / "light.json").write_text(json.dumps(light, indent=1) + "\n")


if __name__ == "__main__":
    if len(sys.argv) > 1 and sys.argv[1] == "check":
        import bake_check

        bake_check.run(sys.argv[2:])
    else:
        main(*[int(a) for a in sys.argv[1:]])
