"""Puts a view together from the baked files alone, with the same sums as the phone: surface colour x lightmap x occlusion, a blurred
reflection, and the key lamp as the only real light. Compare with `shop.py preview`. Used through `bake.py check counter:landscape`."""

import json
import math

import numpy as np

import bake
import kit
import shop
from common import ART, BUILD

import bpy  # noqa: E402
from mathutils import Vector  # noqa: E402


def cube_as_panorama(room, mip, width=128):
    """Reads the reflection file back through the same cube directions, which checks its order too."""
    data = (bake.OUT / f"reflection_{room}.bytes").read_bytes()
    at = sum(6 * (bake.CUBE >> m) ** 2 * 8 for m in range(mip))
    n = bake.CUBE >> mip
    faces = np.frombuffer(data, "<f2", 6 * n * n * 4, at).reshape(6, n, n, 4)[..., :3].astype(float)
    d, _ = bake.directions(width)
    x, y, z = d[..., 0], d[..., 1], d[..., 2]
    ax, ay, az = abs(x), abs(y), abs(z)
    face = np.where((ax >= ay) & (ax >= az), np.where(x > 0, 0, 1), np.where(ay >= az, np.where(y > 0, 2, 3), np.where(z > 0, 4, 5)))
    # The table every graphics API uses: major axis, s and t.
    ma = np.choose(face, [ax, ax, ay, ay, az, az])
    s = np.choose(face, [-z, z, x, x, x, -x]) / ma
    t = np.choose(face, [-y, -y, z, -z, -y, -y]) / ma
    c, r = np.clip(((s + 1) / 2 * n).astype(int), 0, n - 1), np.clip(((t + 1) / 2 * n).astype(int), 0, n - 1)
    return faces[face, r, c]


def image(name, a):
    h, w = a.shape[:2]
    i = bpy.data.images.new(name, w, h, float_buffer=True)
    rgba = np.ones((h, w, 4), np.float32)
    rgba[..., :3] = a[::-1]
    i.pixels.foreach_set(rgba.ravel())
    return i


def ambient(nt, normal, probe):
    """Unity's nine-term ambient light for a surface normal, as nodes. Unity x, y, z are Blender -x, z, -y."""
    new, link = nt.nodes.new, nt.links.new
    sep = new("ShaderNodeSeparateXYZ")
    link(normal, sep.inputs[0])

    def m(op, a, b):
        n = new("ShaderNodeMath")
        n.operation = op
        for i, v in enumerate((a, b)):
            if isinstance(v, (int, float)):
                n.inputs[i].default_value = v
            else:
                link(v, n.inputs[i])
        return n.outputs[0]

    x, y, z = m("MULTIPLY", sep.outputs[0], -1), m("ADD", sep.outputs[2], 0), m("MULTIPLY", sep.outputs[1], -1)
    mul = lambda a, b: m("MULTIPLY", a, b)  # noqa: E731
    basis = [None, y, z, x, mul(x, y), mul(y, z), m("SUBTRACT", mul(mul(z, z), 3), 1), mul(x, z), m("SUBTRACT", mul(x, x), mul(y, y))]
    total = None
    for k, b in enumerate(basis):
        term = new("ShaderNodeVectorMath")
        term.operation = "SCALE"
        term.inputs[0].default_value = probe[:, k]
        if b is None:
            term.inputs["Scale"].default_value = 1
        else:
            link(b, term.inputs["Scale"])
        if total is None:
            total = term.outputs[0]
        else:
            add = new("ShaderNodeVectorMath")
            add.operation = "ADD"
            link(total, add.inputs[0])
            link(term.outputs[0], add.inputs[1])
            total = add.outputs[0]
    top = new("ShaderNodeVectorMath")
    top.operation = "MAXIMUM"
    link(total, top.inputs[0])
    top.inputs[1].default_value = (0, 0, 0)
    return top.outputs[0]


def neutral(x):
    """URP's Neutral tone mapping."""
    curve = lambda v: ((v * (0.2 * v + 0.24 * 0.29) + 0.272 * 0.02) / (v * (0.2 * v + 0.29) + 0.272 * 0.3)) - 0.02 / 0.3  # noqa: E731
    white = 1 / curve(5.3)
    return curve(x * white) * white


def develop(path, exposure):
    """The two pictures a phone shows: plain on low quality, tone mapped on high."""
    from PIL import Image

    i = bpy.data.images.load(str(path))
    a = np.empty(i.size[0] * i.size[1] * i.channels, np.float32)
    i.pixels.foreach_get(a)
    a = a.reshape(i.size[1], i.size[0], i.channels)[::-1, :, :3] * exposure
    srgb = lambda v: np.where(v <= 0.0031308, v * 12.92, 1.055 * np.maximum(v, 1e-9) ** (1 / 2.4) - 0.055)  # noqa: E731
    both = np.concatenate([srgb(np.clip(a, 0, 1)), srgb(np.clip(neutral(np.maximum(a, 0)), 0, 1))], 0 if i.size[0] > i.size[1] else 1)
    Image.fromarray((both * 255).astype(np.uint8)).save(path.with_suffix(".png"))
    bpy.data.images.remove(i)


def rewire(m, room, probe):
    nt = m.node_tree
    bsdf = next((n for n in nt.nodes if n.type == "BSDF_PRINCIPLED"), None)
    out = next(n for n in nt.nodes if n.type == "OUTPUT_MATERIAL")
    if bsdf is None:
        return
    new, link = nt.nodes.new, nt.links.new

    def value(socket):
        return socket.links[0].from_socket if socket.is_linked else None

    def math_(op, a, b=None):
        n = new("ShaderNodeMath")
        n.operation = op
        for i, v in enumerate((a, b)):
            if v is None:
                continue
            if isinstance(v, (int, float)):
                n.inputs[i].default_value = v
            else:
                link(v, n.inputs[i])
        return n.outputs[0]

    def mix(op, a, b, f=1.0):
        n = new("ShaderNodeMixRGB")
        n.blend_type = op
        n.inputs[0].default_value = 1
        if isinstance(f, (int, float)):
            n.inputs[0].default_value = f
        else:
            link(f, n.inputs[0])
        for i, v in ((1, a), (2, b)):
            if hasattr(v, "links"):
                link(v, n.inputs[i])
            else:
                n.inputs[i].default_value = (*v, 1)
        return n.outputs[0]

    base = value(bsdf.inputs["Base Color"])
    metal = value(bsdf.inputs["Metallic"]) or bsdf.inputs["Metallic"].default_value
    rough = value(bsdf.inputs["Roughness"])
    if probe is None:
        uv = new("ShaderNodeUVMap")
        uv.uv_map = "Light"
        light = new("ShaderNodeTexImage")
        light.name, light.interpolation = "lightmap", "Linear"
        link(uv.outputs[0], light.inputs[0])
        light = light.outputs[0]
    else:
        light = ambient(nt, value(bsdf.inputs["Normal"]) or new("ShaderNodeNewGeometry").outputs["Normal"], probe)
    diffuse = mix("MULTIPLY", mix("MULTIPLY", base, light), (0.96, 0.96, 0.96))
    diffuse = mix("MIX", diffuse, (0, 0, 0), metal)
    tc = new("ShaderNodeTexCoord")
    if bsdf.inputs["Normal"].is_linked:
        geo = new("ShaderNodeNewGeometry")
        refl = new("ShaderNodeVectorMath")
        refl.operation = "REFLECT"
        neg = new("ShaderNodeVectorMath")
        neg.operation = "SCALE"
        neg.inputs["Scale"].default_value = -1
        link(geo.outputs["Incoming"], neg.inputs[0])
        link(neg.outputs[0], refl.inputs[0])
        link(value(bsdf.inputs["Normal"]), refl.inputs[1])
        direction = refl.outputs[0]
    else:
        direction = tc.outputs["Reflection"]
    blurred = None
    for mip in range(7):
        env = new("ShaderNodeTexEnvironment")
        env.image = bpy.data.images[f"{room}_{mip}"]
        link(direction, env.inputs[0])
        if blurred is None:
            blurred = env.outputs[0]
        else:
            # mip = 6 r (1.7 - 0.7 r)
            level = math_("MULTIPLY", math_("MULTIPLY", rough, 6), math_("SUBTRACT", 1.7, math_("MULTIPLY", rough, 0.7)))
            k = new("ShaderNodeClamp")
            link(math_("SUBTRACT", level, mip - 1), k.inputs[0])
            blurred = mix("MIX", blurred, env.outputs[0], k.outputs[0])
    f0 = mix("MIX", (0.04, 0.04, 0.04), base, metal)
    # URP: reflection / (r^4 + 1) x (f0 .. grazing)
    r2 = math_("MULTIPLY", rough, rough)
    spec = mix("MULTIPLY", blurred, f0)
    fade = math_("DIVIDE", 1, math_("ADD", math_("MULTIPLY", r2, r2), 1))
    comb = new("ShaderNodeCombineColor")
    for i in range(3):
        link(fade, comb.inputs[i])
    spec = mix("MULTIPLY", spec, comb.outputs[0])
    total = mix("ADD", diffuse, spec)
    glow = bsdf.inputs["Emission Strength"].default_value
    if glow > 0:
        src = value(bsdf.inputs["Emission Color"])
        g = min(glow * bake.EXPOSURE, 6)
        total = mix("ADD", total, mix("MULTIPLY", src, (g, g, g)))
        for l in list(bsdf.inputs["Emission Color"].links):
            nt.links.remove(l)
    link(total, bsdf.inputs["Emission Color"])
    bsdf.inputs["Emission Strength"].default_value = 1
    link(bsdf.outputs[0], out.inputs[0])
    # The surfaces only show their light, they must not light each other.
    m.cycles.emission_sampling = "NONE"


def run(specs):
    data = json.loads((ART / "Data" / "light.json").read_text())
    probes = {p["id"]: np.array(p["sh"]).reshape(3, 9) for p in data["probes"]}
    sc, objs, only_key = bake.scene(16)
    only_key(True)
    for l in bpy.data.lights:
        if l.name == "key":
            l.energy *= bake.EXPOSURE
    sc.cycles.max_bounces = sc.cycles.diffuse_bounces = sc.cycles.glossy_bounces = 0
    sc.cycles.use_denoising = False
    for room in ("inside", "outside"):
        for mip in range(7):
            # The panorama has +Y in its middle, Blender's environment node expects +X there.
            pano = np.roll(cube_as_panorama(room, mip), -32, 1)
            i = image(f"{room}_{mip}", pano)
            i.colorspace_settings.name = "Non-Color"
    maps = {}
    for g in ("inside", "outside"):
        i = bpy.data.images.load(str(bake.OUT / f"light_{g}.exr"))
        i.colorspace_settings.name = "Non-Color"
        maps[g] = i
    done = {}
    for n, o in objs.items():
        g = bake.group(n)
        for s in o.material_slots:
            key = (s.material.name, g)
            if key not in done:
                m = s.material.copy()
                rewire(m, g, None)
                for node in m.node_tree.nodes:
                    if node.name == "lightmap":
                        node.image = maps[g]
                done[key] = m
        for i, s in enumerate(list(o.material_slots)):
            o.data.materials[i] = done[(s.material.name, g)]
    out = BUILD / "bake"
    out.mkdir(parents=True, exist_ok=True)
    r = sc.render
    r.image_settings.file_format, r.image_settings.color_mode, r.image_settings.color_depth = "OPEN_EXR", "RGB", "16"
    exposure = 1.0
    for spec in specs:
        if spec.startswith("x"):
            exposure = float(spec[1:])
            continue
        view, orient, *person = spec.split(":")
        guests = []
        if person:
            before = set(bpy.data.objects)
            from renders import load_character

            at = shop.POINTS["customer"]
            load_character(person[0], "talk", 1.0, (at[0] / 100, at[1] / 100, 0), 180, (("smile", 0.6),))
            sc.frame_set(31)
            k = kit.Kit("item")
            shop.products.P["camera_rangefinder"]["build"](k)
            o = k.join()
            o.location, o.rotation_euler = Vector(shop.POINTS["item"]) / 100, (0, 0, math.radians(200))
            guests = [o for o in bpy.data.objects if o not in before]
            for o in guests:
                for i, s in enumerate(o.material_slots):
                    m = s.material.copy()
                    rewire(m, "inside", probes[view])
                    o.data.materials[i] = m
        c = shop.CAMS[view][orient]
        cd = bpy.data.cameras.new("c")
        fov = c["fov"]
        if person:  # the part of the screen that the deal panel leaves free
            fov = math.degrees(2 * math.atan(math.tan(math.radians(fov) / 2) * 1.35))
        cd.sensor_fit, cd.angle = "VERTICAL", math.radians(fov)
        co = bpy.data.objects.new("c", cd)
        co.location = Vector(c["at"]) / 100
        co.rotation_euler = (Vector(c["look"]) - Vector(c["at"])).to_track_quat("-Z", "Y").to_euler()
        sc.collection.objects.link(co)
        sc.camera = co
        r.resolution_y = 400 if orient == "landscape" else 640
        r.resolution_x = round(r.resolution_y * (2.0 if orient == "landscape" else 0.5))
        path = out / f"{view}_{orient}.exr"
        r.filepath = str(path)
        bpy.ops.render.render(write_still=True)
        develop(path, exposure)
        for o in guests:
            bpy.data.objects.remove(o)
        # What a white surface standing there would show, facing up and facing the player.
        sh = probes[view]
        print(view, "ambient up", np.round((sh[:, 0] + sh[:, 1] - sh[:, 6] - sh[:, 8]) * exposure, 2), "towards the player", np.round((sh[:, 0] - sh[:, 2] + 2 * sh[:, 6]) * exposure, 2))
