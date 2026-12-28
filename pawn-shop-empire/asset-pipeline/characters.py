"""Ten customers: parametric bodies, tailored clothes, hair, one baked texture set each, face shapes and a 53-bone rig."""

import json
import math
import os
import sys
from concurrent.futures import ProcessPoolExecutor

import numpy as np

import human
import kit
from common import ART, BUILD, TEX, hexc
from kit import Kit, circle, export_fbx, rot, smooth_curve, triangles
from skinpaint import paint_eye, paint_skin

import bpy  # noqa: E402
import bmesh  # noqa: E402
from mathutils import Matrix, Vector  # noqa: E402
from mathutils.bvhtree import BVHTree  # noqa: E402

AFR, ASI, CAU = {"african": 1.0}, {"asian": 1.0}, {"caucasian": 1.0}

EXPRESSIONS = {
    "smile": {"mouth-corner-puller": 0.9, "mouth-parling": 0.25, "eye-left-slit": 0.35, "eye-right-slit": 0.35, "eyebrows-left-up": 0.15, "eyebrows-right-up": 0.15},
    "talk": {"mouth-open": 0.55, "mouth-part-later": 0.2},
    "talk_round": {"mouth-open": 0.3, "mouth-pursing": 0.6, "mouth-protusion": 0.4},
    "angry": {"eyebrows-left-down": 1.0, "eyebrows-right-down": 1.0, "mouth-compression": 0.6, "mouth-depression": 0.35, "nose-compression": 0.3, "eye-left-slit": 0.3, "eye-right-slit": 0.3},
    "worried": {"eyebrows-left-inner-up": 1.0, "eyebrows-right-inner-up": 1.0, "mouth-depression": 0.6, "mouth-retraction": 0.2},
    "surprised": {"eyebrows-left-up": 1.0, "eyebrows-right-up": 1.0, "eye-left-opened-up": 0.8, "eye-right-opened-up": 0.8, "mouth-open": 0.35},
    "blink": {"eye-left-closure": 1.0, "eye-right-closure": 1.0},
}

# fmt: off
CAST = {
    "c01": dict(cm=183, name="Marcus Bell", sex=1, age=34, race=AFR, muscle=.66, weight=.52, height=.66, tone="#7a4a30", lips="#7c4338", iris="#3a2212", hair="#120d0b", style="crop", stubble=.75,
                face={"head/head-rectangular": .4, "chin/chin-width-incr": .4, "nose/nose-point-width-incr": .2, "eyebrows/eyebrows-trans-down": .2},
                top=("tee", "#d9d4c6", "fabric_weave"), jacket=("denim", "#3f5f86", "fabric_twill", {"open": .075}), bottom=("jeans", "#23262e", "fabric_twill"), shoes=("sneaker", "#e8e4da")),
    "c02": dict(cm=171, name="Elena Vogel", sex=0, age=41, race=CAU, muscle=.45, weight=.42, height=.62, tone="#dba88c", lips="#a94a48", iris="#4d6a72", hair="#5b3722", style="bun", makeup=.6, glasses="#2a1d18",
                face={"head/head-oval": .5, "nose/nose-width1-decr": .4, "cheek/l-cheek-bones-incr": .5, "nose/nose-hump-incr": .2, "chin/chin-width-decr": .3},
                top=("blouse", "#efe9dc", "fabric_weave"), jacket=("blazer", "#24395c", "fabric_twill", {"button": 1}), bottom=("slacks", "#24395c", "fabric_twill"), shoes=("flat", "#1b1a1c")),
    "c03": dict(cm=175, name="Deniz Aydin", sex=1, age=27, race={"caucasian": .75, "asian": .25}, muscle=.44, weight=.36, height=.55, tone="#c18a65", lips="#a3614f", iris="#4a2f18", hair="#1d1512", style="messy", stubble=.5, brow_weight=1.5,
                face={"nose/nose-hump-incr": .5, "head/head-triangular": .4, "eyes/l-eye-bag-incr": .5, "nose/nose-scale-vert-incr": .3},
                top=("hoodie", "#6f7466", "fabric_weave"), jacket=None, bottom=("jeans", "#3d5372", "fabric_twill"), shoes=("sneaker", "#33363b")),
    "c04": dict(cm=163, name="Priya Nair", sex=0, age=32, race={"asian": .35, "caucasian": .45, "african": .2}, muscle=.42, weight=.46, height=.42, tone="#9d6d4f", lips="#94403f", iris="#2f1b10", hair="#17100e", style="long", makeup=.75, brow_weight=1.15,
                face={"head/head-oval": .6, "eyes/l-eye-scale-incr": .45, "mouth/mouth-upperlip-volume-incr": .3, "mouth/mouth-lowerlip-volume-incr": .3, "nose/nose-point-width-decr": .2},
                top=("tunic", "#8d2f4c", "fabric_weave"), jacket=("cardigan", "#d8b676", "fabric_weave", {"open": .07, "hem": .62, "pattern": "knit"}), bottom=("slacks", "#2d2a33", "fabric_weave"), shoes=("flat", "#8a5a35")),
    "c05": dict(cm=174, name="Walter Finch", sex=1, age=69, race=CAU, muscle=.38, weight=.55, height=.55, tone="#e0b39b", lips="#b5746a", iris="#6b7f8c", hair="#aaa49b", style="balding", moustache=1, glasses="#b08a3e", brow_weight=1.4, blush=.5,
                face={"nose/nose-volume-incr": .4, "nose/nose-hump-incr": .3, "head/head-round": .3, "ears/l-ear-scale-incr": .4, "eyes/l-eye-bag-incr": .5},
                top=("shirt", "#efe9dd", "fabric_weave", {"bowtie": "#7a1f2a"}), jacket=("blazer", "#7b6547", "fabric_twill", {"open": .055, "waistcoat": "#54442f"}), bottom=("slacks", "#4b4038", "fabric_twill"), shoes=("oxford", "#3b2418")),
    "c06": dict(cm=159, name="Rosa Marchetti", sex=0, age=63, race=CAU, muscle=.4, weight=.66, height=.36, tone="#d6a07f", lips="#b1524d", iris="#5b4426", hair="#b9b2aa", style="curly", makeup=.45, blush=.55, earrings="gold",
                face={"head/head-round": .6, "mouth/mouth-dimples-in": .4, "nose/nose-volume-incr": .2},
                top=("dress", "#35566b", "fabric_weave", {"pattern": "floral", "skirt": .30}), jacket=("cardigan", "#b9473f", "fabric_weave", {"open": .06, "pattern": "knit"}), bottom=None, shoes=("flat", "#4a2f22")),
    "c07": dict(cm=180, name="Vince Doyle", sex=1, age=46, race=CAU, muscle=.58, weight=.56, height=.6, tone="#cf9c80", lips="#a5665a", iris="#59704f", hair="#2b211b", style="slick", stubble=.7, chain=True,
                face={"head/head-square": .6, "nose/nose-hump-incr": .5, "nose/nose-width2-incr": .3, "eyebrows/eyebrows-angle-down": .4, "chin/chin-cleft-incr": .5, "eyes/l-eye-height2-decr": .4},
                top=("tee", "#2c2c30", "fabric_weave"), jacket=("biker", "#1b1a1b", "leather", {"open": .065}), bottom=("jeans", "#1f2126", "fabric_twill"), shoes=("oxford", "#1b1716")),
    "c08": dict(cm=172, name="Amara Okafor", sex=0, age=30, race=AFR, muscle=.5, weight=.44, height=.64, tone="#5f3a26", lips="#7d2f36", iris="#2a170d", hair="#100b0a", style="afro", makeup=.8, earrings="gold",
                face={"head/head-diamond": .4, "cheek/l-cheek-bones-incr": .6, "eyes/l-eye-scale-incr": .3},
                top=("dress", "#d9992b", "fabric_weave", {"skirt": .42}), jacket=("blazer", "#f0e8da", "fabric_twill", {"open": .06}), bottom=None, shoes=("flat", "#c08a3c")),
    "c09": dict(cm=179, name="Hank Novak", sex=1, age=57, race=CAU, muscle=.62, weight=.74, height=.58, tone="#d79f83", lips="#ad6b5f", iris="#5f7d92", hair="#7b6a58", style="cap", moustache=1.3, stubble=.45, brow_weight=1.3, blush=.6,
                face={"head/head-fat-incr": .5, "nose/nose-volume-incr": .5, "chin/chin-jaw-drop-incr": .3, "neck/neck-double-incr": .5},
                top=("tee", "#8a8577", "fabric_weave"), jacket=("flannel", "#8c2b25", "fabric_weave", {"open": .055, "pattern": "plaid"}), bottom=("jeans", "#46607f", "fabric_twill"), shoes=("boot", "#7a5230")),
    "c10": dict(cm=162, name="Mei Tanaka", sex=0, age=48, race=ASI, muscle=.42, weight=.4, height=.44, tone="#dcae8b", lips="#a5474b", iris="#2b1a10", hair="#181314", style="bob", makeup=.5,
                face={"head/head-oval": .3, "cheek/l-cheek-bones-incr": .3},
                top=("turtleneck", "#26252a", "fabric_weave", {"pattern": "knit"}), jacket=("coat", "#8d7257", "fabric_twill", {"open": .06, "hem": .42}), bottom=("slacks", "#2b2b30", "fabric_twill"), shoes=("boot", "#201d1d")),
}
# fmt: on


# ------------------------------------------------------------------ bake materials


def bake_material(name, spec):
    """A node material that exposes base colour, roughness/metallic and bump so each can be baked."""
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    N = lambda t: nt.nodes.new("ShaderNode" + t)  # noqa: E731
    L = nt.links.new
    out, bsdf = N("OutputMaterial"), N("BsdfPrincipled")
    L(bsdf.outputs[0], out.inputs[0])
    co = N("TexCoord")

    def img(path, vector=None, srgb=True, box=0.0):
        t = N("TexImage")
        t.image = bpy.data.images.load(str(path), check_existing=True)
        t.image.colorspace_settings.name = "sRGB" if srgb else "Non-Color"
        if box:
            t.projection, t.projection_blend = "BOX", box
        if vector:
            L(vector, t.inputs[0])
        return t

    def rgb(h):
        n = N("RGB")
        c = hexc(h) if isinstance(h, str) else h
        n.outputs[0].default_value = [*[(v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4) for v in c], 1]
        return n.outputs[0]

    def mix(a, b, fac=1.0, mode="MULTIPLY"):
        n = N("Mix")
        n.data_type, n.blend_type = "RGBA", mode
        if hasattr(fac, "links"):
            L(fac, n.inputs[0])
        else:
            n.inputs[0].default_value = fac
        L(a, n.inputs[6])
        L(b, n.inputs[7])
        return n.outputs[2]

    def math_(op, a, b=0.0):
        n = N("Math")
        n.operation = op
        if op == "SMOOTH_MAX":
            n.inputs[2].default_value = 0.12
        for i, v in enumerate((a, b)):
            if hasattr(v, "links"):
                L(v, n.inputs[i])
            else:
                n.inputs[i].default_value = v
        return n.outputs[0]

    kind = spec["kind"]
    height = None
    if kind in ("skin", "eye"):
        uv = N("UVMap")
        uv.uv_map = "Paint"
        folder = BUILD / "skin"
        if kind == "eye":
            base, rough, metal = img(folder / f"{spec['who']}_eye.png", uv.outputs[0]).outputs[0], 0.12, 0.0
        else:
            base = img(folder / f"{spec['who']}_A.png", uv.outputs[0]).outputs[0]
            rough = img(folder / f"{spec['who']}_R.png", uv.outputs[0], False).outputs[0]
            metal = 0.0
            height = (img(folder / f"{spec['who']}_B.png", uv.outputs[0], False).outputs[0], 0.0011)
    else:
        mp = N("Mapping")
        L(co.outputs["Object"], mp.inputs[0])
        s = 1 / spec["tile"]
        mp.inputs["Scale"].default_value = (s, s, s)
        a = img(TEX / "Library" / f"{spec['tex']}_A.jpg", mp.outputs[0], box=0.25).outputs[0]
        base = mix(a, rgb(spec["color"]))
        sep = N("SeparateXYZ")
        L(co.outputs["Object"], sep.inputs[0])
        pat = spec.get("pattern")
        if pat == "plaid":
            for freq, col, w in ((11.0, "#1d1a1c", 0.75), (11.0, "#e6d7b8", 0.45), (33.0, "#1d1a1c", 0.25)):
                for axis, off in ((0, 0.0), (2, 0.35)):
                    p = math_("PINGPONG", math_("ADD", math_("MULTIPLY", sep.outputs[axis], freq), off + (0.5 if col == "#e6d7b8" else 0)), 0.5)
                    band = math_("LESS_THAN", p, 0.05 if col == "#e6d7b8" else 0.17)
                    base = mix(base, rgb(col), math_("MULTIPLY", band, w), "MIX")
        elif pat == "floral":
            v = N("TexVoronoi")
            v.inputs["Scale"].default_value = 26
            L(co.outputs["Object"], v.inputs["Vector"])
            for lim, col in ((0.42, "#e9d9bf"), (0.17, "#c8553d")):
                base = mix(base, rgb(col), math_("LESS_THAN", v.outputs["Distance"], lim * 0.8), "MIX")
        elif pat == "knit":
            w = N("TexWave")
            w.wave_type, w.bands_direction = "BANDS", "X"
            w.inputs["Scale"].default_value = 34
            w.inputs["Distortion"].default_value = 0.6
            L(co.outputs["Object"], w.inputs["Vector"])
            height = (w.outputs["Fac"], 0.0035)
            base = mix(base, rgb("#8c8c8c"), math_("MULTIPLY", math_("SUBTRACT", 1.0, w.outputs["Fac"]), 0.35))
        rough, metal = spec.get("rough", 0.85), spec.get("metal", 0.0)
        fold = spec.get("fold", 0.0)
        if fold:
            stretch = N("Mapping")
            stretch.inputs["Scale"].default_value = (1.0, 1.0, 0.5)
            stretch.inputs["Rotation"].default_value = (0.35, 0.6, 0)
            L(co.outputs["Object"], stretch.inputs[0])
            waves = []
            for scale, amp in ((4.5, 0.020), (11.0, 0.0030)):
                n1 = N("TexNoise")
                n1.inputs["Scale"].default_value, n1.inputs["Detail"].default_value, n1.inputs["Distortion"].default_value = scale, 1.0, 0.5
                L(stretch.outputs[0], n1.inputs["Vector"])
                waves.append(math_("MULTIPLY", math_("SMOOTH_MAX", n1.outputs[0], 0.42), fold * amp))
            f = math_("ADD", *waves)
            if height:
                f = math_("ADD", f, math_("MULTIPLY", height[0], height[1]))
            height = (f, 1.0)
        if spec.get("hair"):
            w = N("TexNoise")
            w.inputs["Scale"].default_value, w.inputs["Detail"].default_value = 1.0, 3.0
            uv = N("UVMap")
            uv.uv_map = "Paint"
            st = N("Mapping")
            st.inputs["Scale"].default_value = (spec["hair"], 3.0, 1)
            L(uv.outputs[0], st.inputs[0])
            L(st.outputs[0], w.inputs["Vector"])
            strands = w.outputs[0]
            base = mix(rgb(np.array(hexc(spec["color"])) * (0.40 + 0.35 * hexc(spec["color"]).mean())), rgb(np.clip(np.array(hexc(spec["color"])) * 1.35 + 0.02, 0, 1)), math_("MULTIPLY", math_("SUBTRACT", strands, 0.28), 2.0), "MIX")
            height = (strands, 0.004)
    for sock, v in (("Base Color", base), ("Roughness", rough), ("Metallic", metal)):
        if hasattr(v, "links"):
            L(v, bsdf.inputs[sock])
        else:
            bsdf.inputs[sock].default_value = v
    if height:
        b = N("Bump")
        b.inputs["Strength"].default_value = 1.0
        b.inputs["Distance"].default_value = height[1]
        L(height[0], b.inputs["Height"])
        L(b.outputs[0], bsdf.inputs["Normal"])
    # sources for the emission passes
    comb = N("CombineColor")
    for sock, v in (("Red", metal), ("Blue", rough)):
        if hasattr(v, "links"):
            L(v, comb.inputs[sock])
        else:
            comb.inputs[sock].default_value = v
    e1, e2, target = N("Emission"), N("Emission"), N("TexImage")
    L(base, e1.inputs[0])
    L(comb.outputs[0], e2.inputs[0])
    e1.name, e2.name, target.name, bsdf.name, out.name = "pass_albedo", "pass_mask", "target", "pass_surface", "out"
    return m


CLOTH = dict(kind="cloth", tile=0.10, rough=0.86, fold=1.0)


def cloth(color, tex="fabric_weave", **kw):
    d = dict(CLOTH, color=color, tex=tex, **kw)
    if tex == "leather":
        d.update(rough=0.42, tile=0.06, fold=1.2)
    if tex == "fabric_twill":
        d.update(tile=0.07)
    return d


SOLID = lambda color, rough=0.5, metal=0.0, tex="plastic": dict(kind="cloth", color=color, tex=tex, tile=0.05, rough=rough, metal=metal)  # noqa: E731


# ------------------------------------------------------------------ builder


class Character:
    def __init__(self, cid, spec):
        self.id, self.s = cid, spec
        V = human.shape(spec["sex"], spec["age"], spec["race"], spec["muscle"], spec["weight"], spec["height"], details=spec["face"])
        _, self.vt, self.F = human.base()
        body = np.unique(self.F["body"][0])
        self.ground = V[body, 2].min()
        V[:, 2] -= self.ground
        V *= spec["cm"] / 100 / V[body, 2].max()
        self.V, self.body = V, body
        self.J = human.bones(V)
        self.names, self.W = human.weights()
        self.keys = {k: human.expression(u, spec["race"]) * 0.95 for k, u in EXPRESSIONS.items()}
        self.parts, self.mats = [], {}
        self.arm_w = self.W[:, [i for i, n in enumerate(self.names) if n.split("_")[0] in ("upperarm", "lowerarm", "hand", "thumb", "index", "middle", "ring", "pinky")]].sum(1)
        self.leg_w = self.W[:, [i for i, n in enumerate(self.names) if n.split("_")[0] in ("thigh", "calf", "foot", "ball")]].sum(1)
        f = self.F["body"][0]
        self.body_bvh = BVHTree.FromPolygons([tuple(v) for v in V[: 13380]], f.tolist())
        tri = np.concatenate([f[:, [0, 1, 2]], f[:, [0, 2, 3]]])
        self.ref_tris = tri
        self.ref_bvh = BVHTree.FromPolygons([tuple(v) for v in V[:13380]], tri.tolist())
        self.garments = []
        self.head_c = (self.J["head"]["head"] + self.J["head"]["tail"]) / 2

    # -------------------------------------------------- plumbing

    def mat(self, key, spec):
        if key not in self.mats:
            self.mats[key] = bake_material(f"{self.id}_{key}", spec)
        return self.mats[key]

    def add(self, verts, faces, mat, density=1.0, weights=None, rigid=None, keys=None, paint=None, unwrap=True, smooth=True):
        """Registers a finished piece. Weights come from the nearest skin unless given or rigid to one bone."""
        me = bpy.data.meshes.new(mat.name)
        me.from_pydata([tuple(map(float, v)) for v in verts], [], [list(map(int, f)) for f in faces])
        me.validate()
        me.materials.append(mat)
        me.polygons.foreach_set("use_smooth", [smooth] * len(me.polygons))
        V = np.array([v.co for v in me.vertices])
        pv = me.uv_layers.new(name="Paint")
        if paint is not None:
            pv.data.foreach_set("uv", np.asarray(paint, float).ravel())
        if rigid:
            weights = np.zeros((len(V), len(self.names)))
            weights[:, self.names.index(rigid)] = 1
        elif weights is None:
            weights = self.skin(V)
        ob = bpy.data.objects.new(mat.name, me)
        bpy.context.scene.collection.objects.link(ob)
        self.parts.append(dict(ob=ob, w=weights, keys=keys, density=density, unwrap=unwrap))
        return ob

    def add_kit(self, k, mat, density=1.0, rigid=None, smooth_angle=40):
        """Turns loose kit primitives (already in metres*100) into one registered piece."""
        verts, faces, n = [], [], 0
        for ob in k.parts:
            verts += [v.co * 0.01 for v in ob.data.vertices]
            faces += [[i + n for i in p.vertices] for p in ob.data.polygons]
            n += len(ob.data.vertices)
            bpy.data.objects.remove(ob)
        k.parts = []
        ob = self.add(verts, faces, mat, density, rigid=rigid)
        ob.data.set_sharp_from_angle(angle=math.radians(smooth_angle))
        return ob

    def skin(self, P):
        out = np.zeros((len(P), len(self.names)))
        for i, p in enumerate(P):
            q, _, t, _ = self.ref_bvh.find_nearest(Vector(p))
            a, b, c = self.V[self.ref_tris[t]]
            v0, v1, v2 = b - a, c - a, np.array(q) - a
            d00, d01, d11, d20, d21 = v0 @ v0, v0 @ v1, v1 @ v1, v2 @ v0, v2 @ v1
            den = max(d00 * d11 - d01 * d01, 1e-14)
            v = (d11 * d20 - d01 * d21) / den
            w = (d00 * d21 - d01 * d20) / den
            out[i] = np.clip([1 - v - w, v, w], 0, 1) @ self.W[self.ref_tris[t]]
        return out / out.sum(1, keepdims=True)

    @staticmethod
    def smooth_weights(w, faces, rounds):
        n = len(w)
        nb = [set() for _ in range(n)]
        for f in faces:
            for a, b in zip(f, [*f[1:], f[0]]):
                nb[a].add(b)
                nb[b].add(a)
        for _ in range(rounds):
            w = np.array([0.5 * w[i] + 0.5 * w[list(nb[i])].mean(0) if nb[i] else w[i] for i in range(n)])
        return w / w.sum(1, keepdims=True)

    # -------------------------------------------------- body

    def faces_of(self, group, keep):
        f, u = self.F[group]
        m = keep[f].any(1)
        f, u = f[m], u[m]
        idx, inv = np.unique(f, return_inverse=True)
        return idx, inv.reshape(f.shape), self.vt[u].reshape(-1, 2)

    def add_body(self):
        covered = np.zeros(len(self.V), bool)
        n = self.normals()
        trees = [BVHTree.FromPolygons([tuple(v) for v in g[0]], [list(f) for f in g[1]]) for g in self.garments]
        z_shoe = 0.05 if self.s["shoes"][0] == "flat" else 0.11
        for i in self.body:
            p, d = Vector(self.V[i]), Vector(n[i])
            covered[i] = any(t.ray_cast(p - d * 0.004, d, 0.09)[0] is not None for t in trees) or self.V[i, 2] < z_shoe * 0.9
        f = self.F["body"][0]
        covered[self.V[:, 2] > self.J["neck_01"]["head"][2] - 0.085] &= self.arm_w[self.V[:, 2] > self.J["neck_01"]["head"][2] - 0.085] > 0.5
        show = ~covered
        for _ in range(2):  # keep a margin under cuffs and collars
            show2 = show.copy()
            hit = show[f].any(1)
            show2[f[hit].ravel()] = True
            show = show2
        show[self.V[:, 2] < z_shoe * 0.7] = False
        m = self.mat("skin", dict(kind="skin", who=self.id))
        neck = self.J["neck_01"]["head"][2]
        head = np.zeros(len(self.V), bool)
        head[self.body] = self.V[self.body, 2] > neck - 0.10
        head &= self.arm_w < 0.02
        visible, is_head = show[f].all(1), head[f].all(1)
        for sel, dens in ((visible & is_head, 2.1), (visible & ~is_head, 1.0)):
            if not sel.any():
                continue
            u = self.F["body"][1][sel]
            idx, inv = np.unique(f[sel], return_inverse=True)
            inv = inv.reshape(-1, 4)
            self.add(self.V[idx], inv, m, dens, self.W[idx], keys={k: d[idx] for k, d in self.keys.items()} if dens > 2 else None, paint=self.vt[u].reshape(-1, 2), unwrap=False)
        for side in ("l", "r"):
            ef = self.F[f"helper-{side}-eye"][0]
            idx, inv = np.unique(ef, return_inverse=True)
            P = self.V[idx]
            c = self.J_eye(side)
            r = np.abs(P - P.mean(0)).max()
            uv = np.stack([0.5 + (P[:, 0] - c[0]) / (2 * r), 0.5 + (P[:, 2] - c[2]) / (2 * r)], 1)
            front = P[inv.reshape(-1, 4)][:, :, 1].mean(1) < c[1] + r * 0.35
            q = inv.reshape(-1, 4)[front]
            self.add(P, q, self.mat("eye", dict(kind="eye", who=self.id)), 3.0, rigid="head", paint=uv[q].reshape(-1, 2))
        for g in ("helper-upper-teeth", "helper-lower-teeth"):
            tf = self.F[g][0]
            idx, inv = np.unique(tf, return_inverse=True)
            self.add(self.V[idx], inv.reshape(-1, 4), self.mat("teeth", SOLID("#e9e2d2", 0.3)), 0.8, rigid="head", keys={k: d[idx] for k, d in self.keys.items()})

    def J_eye(self, side):
        return human.joint(self.V, f"joint-{side}-eye")

    def normals(self):
        f = self.F["body"][0]
        V = self.V
        fn = np.cross(V[f[:, 2]] - V[f[:, 0]], V[f[:, 3]] - V[f[:, 1]])
        n = np.zeros_like(V)
        for k in range(4):
            np.add.at(n, f[:, k], fn)
        return n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-12)

    # -------------------------------------------------- garments from the body-hugging helper mesh

    def garment(self, mat, source="helper-tights", off=0.010, looseness=6, region="top", hem=None, sleeve=1.0, neckline=None, opening=None, under=None, density=1.0, rim=0.006, legs=None, fit=None, flare=0.0):
        f = self.F[source][0]
        idx, inv = np.unique(f, return_inverse=True)
        f = inv.reshape(-1, 4)
        P, arm, leg = self.V[idx].copy(), self.arm_w[idx], self.leg_w[idx]
        nrm = np.zeros_like(P)
        fn = np.cross(P[f[:, 2]] - P[f[:, 0]], P[f[:, 3]] - P[f[:, 1]])
        for k in range(4):
            np.add.at(nrm, f[:, k], fn)
        nrm /= np.maximum(np.linalg.norm(nrm, axis=1, keepdims=True), 1e-12)
        o = np.full(len(P), off)
        if fit:
            o = np.array([fit(p, a, l) for p, a, l in zip(P, arm, leg)])
        Q = P + nrm * o[:, None]
        nb = [[] for _ in P]
        for q in f:
            for a, b in zip(q, np.roll(q, -1)):
                nb[a].append(b)
                nb[b].append(a)
        nb = [np.array(sorted(set(x))) for x in nb]
        for _ in range(looseness):
            Q = 0.45 * Q + 0.55 * np.array([Q[x].mean(0) for x in nb])
            for i in range(len(Q)):  # stay outside the body and whatever is worn underneath
                h, n, _, _ = self.body_bvh.find_nearest(Vector(Q[i]))
                gap = (Vector(Q[i]) - h).dot(n)
                if gap < o[i] * 0.75:
                    Q[i] += np.array(n) * (o[i] * 0.75 - gap)
        if flare:
            zt = self.J["pelvis"]["head"][2]
            t = np.clip((zt - Q[:, 2]) / zt, 0, 1)
            c = P[:, :2].mean(0)
            Q[:, :2] = c + (Q[:, :2] - c) * (1 + flare * t[:, None])
        bm = bmesh.new()
        la = bm.verts.layers.float.new("arm")
        ll = bm.verts.layers.float.new("leg")
        la, ll = bm.verts.layers.float["arm"], bm.verts.layers.float["leg"]
        vs = [bm.verts.new(p) for p in Q]
        for v, a, l in zip(vs, arm, leg):
            v[la], v[ll] = float(a), float(l)
        for q in f:
            bm.faces.new([vs[i] for i in q])

        def cut(co, no, test):
            geom = [x for x in bm.faces if test(x)]
            e = {ed for x in geom for ed in x.edges}
            v = {vv for x in geom for vv in x.verts}
            bmesh.ops.bisect_plane(bm, geom=[*geom, *e, *v], plane_co=co, plane_no=no, dist=1e-5)

        def drop(test):
            bmesh.ops.delete(bm, geom=[x for x in bm.faces if test(x)], context="FACES")

        A = lambda x: sum(v[la] for v in x.verts) / len(x.verts)  # noqa: E731
        ctr = lambda x: x.calc_center_median()  # noqa: E731
        if region == "top":
            if hem is not None:
                cut((0, 0, hem), (0, 0, 1), lambda x: A(x) < 0.5)
                drop(lambda x: A(x) < 0.5 and ctr(x).z < hem)
            for s, sx in (("l", 1), ("r", -1)):
                a, b, c = (np.array(self.J[f"{n}_{s}"]["head"]) for n in ("upperarm", "lowerarm", "hand"))
                p, d = (a + (b - a) * sleeve * 2, b - a) if sleeve < 0.5 else (b + (c - b) * (sleeve * 2 - 1), c - b)
                cut(p, d, lambda x: A(x) > 0.5 and ctr(x).x * sx > 0)
                drop(lambda x: A(x) > 0.5 and ctr(x).x * sx > 0 and (np.array(ctr(x)) - p) @ d > 0)
        else:
            zt, zb = legs
            cut((0, 0, zt), (0, 0, 1), lambda x: A(x) < 0.5)
            cut((0, 0, zb), (0, 0, 1), lambda x: A(x) < 0.5)
            drop(lambda x: A(x) > 0.3 or not zb <= ctr(x).z <= zt)
        if neckline and region == "top":  # a funnel around the neck: (radius, how much lower at the throat)
            radius, dip = neckline
            nz = np.array(self.J["neck_01"]["head"]) + [0, 0.004, -0.030]
            near = lambda x: A(x) < 0.5 and (Vector(ctr(x)) - Vector(nz)).length < 0.24  # noqa: E731
            planes = []
            for a in np.linspace(0, 2 * math.pi, 14, endpoint=False):
                d = np.array([math.sin(a), -math.cos(a), 0])
                no = d + np.array([0, dip / 0.09, 0]) - np.array([0, 0, 1.0])
                co = nz + d * radius
                cut(co, no, near)
                planes.append((co, no))
            drop(lambda x: near(x) and all((np.array(ctr(x)) - co) @ no < 1e-6 for co, no in planes))
        if opening:
            yc = float(self.J["spine_02"]["head"][1])
            pts = opening  # [(z, half width), ...] from the hem upwards
            for (z0, g0), (z1, g1) in zip(pts, pts[1:]):
                for sx in (1, -1):
                    d = Vector((sx * (g1 - g0), 0, z1 - z0))
                    no = d.cross(Vector((0, 1, 0))).normalized()
                    cut((sx * g0, 0, z0), no, lambda x: ctr(x).y < yc and z0 - 0.03 < ctr(x).z < z1 + 0.03 and A(x) < 0.6 and abs(ctr(x).x) < 0.2)
            zs, gs = [p[0] for p in pts], [p[1] for p in pts]
            drop(lambda x: ctr(x).y < yc and A(x) < 0.6 and abs(ctr(x).x) < np.interp(ctr(x).z, zs, gs, left=gs[0], right=gs[-1]) - 1e-4 and ctr(x).z > zs[0] - 0.05)
        bmesh.ops.dissolve_degenerate(bm, dist=1e-4, edges=bm.edges[:])
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
        if rim:  # fold the cut edges inwards so the cloth has thickness
            bm.normal_update()
            edge = [e for e in bm.edges if e.is_boundary]
            nv = {v: v.normal.copy() for e in edge for v in e.verts}
            new = bmesh.ops.extrude_edge_only(bm, edges=edge)["geom"]
            nvs = [g for g in new if isinstance(g, bmesh.types.BMVert)]
            for v in nvs:
                src = min((e.other_vert(v) for e in v.link_edges if e.other_vert(v) in nv), key=lambda q: (q.co - v.co).length, default=None)
                if src:
                    v.co = src.co - nv[src] * rim
        bmesh.ops.triangulate(bm, faces=[x for x in bm.faces if len(x.verts) > 4])
        bm.verts.index_update()
        verts = np.array([v.co for v in bm.verts])
        faces = [[v.index for v in x.verts] for x in bm.faces]
        bm.free()
        g = (verts, faces, source)
        self.garments.append(g)
        w = self.skin(verts)
        w = self.smooth_weights(w, faces, 10 if source == "helper-skirt" else 2)
        self.pending.append(dict(v=verts, f=faces, mat=mat, w=w, density=density, layer=len(self.garments)))
        return BVHTree.FromPolygons([tuple(v) for v in verts], faces)

    def flush(self):
        """Adds the garments, dropping whatever an outer layer hides."""
        for i, g in enumerate(self.pending):
            outer = [BVHTree.FromPolygons([tuple(v) for v in o["v"]], o["f"]) for o in self.pending[i + 1 :] if not o.get("over")]
            f = g["f"]
            if outer:
                me = bpy.data.meshes.new("t")
                me.from_pydata([tuple(v) for v in g["v"]], [], f)
                hid = np.array([any(t.ray_cast(v.co - v.normal * 0.002, v.normal, 0.06)[0] is not None for t in outer) for v in me.vertices])
                bpy.data.meshes.remove(me)
                show = ~hid
                for _ in range(2):
                    s2 = show.copy()
                    for q in f:
                        if show[q].any():
                            s2[q] = True
                    show = s2
                f = [q for q in f if show[q].all()]
            used = np.unique([i for q in f for i in q])
            if len(used) == 0:
                continue
            remap = np.full(len(g["v"]), -1)
            remap[used] = np.arange(len(used))
            self.add(g["v"][used], [[remap[i] for i in q] for q in f], g["mat"], g["density"], g["w"][used])

    # -------------------------------------------------- surface helpers

    def front(self, tree, x, z, off=0.004, back=False):
        d = Vector((0, -1, 0)) if back else Vector((0, 1, 0))
        o = Vector((x, 0.6 if back else -0.6, z))
        h, n, _, _ = tree.ray_cast(o, d)
        if h is None:
            h, n, _, _ = tree.find_nearest(Vector((x, -0.12 if not back else 0.12, z)))
        if n.dot(d) > 0:
            n = -n
        return np.array(h + n * off), np.array(n)

    def patch(self, tree, mat, uv, nu=5, nv=8, off=0.005, thick=0.003, density=1.0, back=False):
        """A panel that hugs a garment: uv(s, t) -> (x, z)."""
        top = [[self.front(tree, *uv(i / (nu - 1), j / (nv - 1)), off, back)[0] for i in range(nu)] for j in range(nv)]
        nrm = [[self.front(tree, *uv(i / (nu - 1), j / (nv - 1)), off, back)[1] for i in range(nu)] for j in range(nv)]
        V = [p for r in top for p in r] + [p - n * (off + thick) for r, m in zip(top, nrm) for p, n in zip(r, m)]
        n = nu * nv
        F = [[j * nu + i, j * nu + i + 1, (j + 1) * nu + i + 1, (j + 1) * nu + i] for j in range(nv - 1) for i in range(nu - 1)]
        ring = [i for i in range(nu)] + [j * nu + nu - 1 for j in range(1, nv)] + [(nv - 1) * nu + i for i in range(nu - 2, -1, -1)] + [j * nu for j in range(nv - 2, 0, -1)]
        F += [[a, a + n, b + n, b] for a, b in zip(ring, ring[1:] + ring[:1])]
        F = self.oriented(V, F)
        return self.add(V, F, mat, density)

    @staticmethod
    def oriented(V, F):
        bm = bmesh.new()
        vs = [bm.verts.new(tuple(v)) for v in V]
        for f in F:
            try:
                bm.faces.new([vs[i] for i in f])
            except ValueError:
                pass
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
        bm.verts.index_update()
        out = [[v.index for v in f.verts] for f in bm.faces]
        bm.free()
        return out

    def buttons(self, tree, pts, mat, r=0.0065):
        k = Kit("b")
        for x, z in pts:
            p, n = self.front(tree, x, z, 0.004)
            q = Vector((0, 0, 1)).rotation_difference(Vector(n)).to_euler()
            k.cyl(r * 100, 0.3, [c * 100 for c in p], "plastic_dark", [math.degrees(a) for a in q], seg=10, bevel=0.06)
        self.add_kit(k, mat, 0.6)

    def neck_ring(self, z, n=28, off=0.006, tree=None, a0=0.0, a1=360.0, tilt=0.35):
        """Points around the neck at height z above the neck joint; angle 0 is the throat."""
        c = np.array(self.J["neck_01"]["head"]) * 0.55 + np.array(self.J["neck_01"]["tail"]) * 0.45
        c[2] = self.J["neck_01"]["head"][2] + z
        out = []
        for a in np.linspace(a0, a1, n, endpoint=abs(a1 - a0) < 359.9):
            t = math.radians(a)
            d = Vector((math.sin(t), -math.cos(t), 0))
            o = Vector(c) + Vector((0, 0, -tilt * 0.06 * math.cos(t)))
            h = None
            for tr in [tree] if tree else [self.body_bvh]:
                h, _, _, _ = tr.ray_cast(o, d, 0.35)
            r = (h - o).length if h else 0.07
            out.append(np.array(o + d * (min(r, 0.13) + off)))
        return np.array(out)

    def collar(self, mat, rings, a0=22, a1=338, n=26, closed=False, density=1.2, tilt=0.35):
        """Lofts rings of (z, offset) around the neck into a standing or folded collar."""
        R = [self.neck_ring(z, n, o, a0=0 if closed else a0, a1=360 if closed else a1, tilt=tilt) for z, o in rings]
        V = np.concatenate(R)
        m = len(R[0])
        F = [[j * m + i, j * m + (i + 1) % m, (j + 1) * m + (i + 1) % m, (j + 1) * m + i] for j in range(len(R) - 1) for i in range(m if closed else m - 1)]
        return self.add(V, self.oriented(V, F), mat, density)


# ------------------------------------------------------------------ wardrobe


def dress_up(c):
    s = c.s
    c.pending = []
    J = c.J
    waist, crotch, neck = J["spine_01"]["head"][2], J["thigh_l"]["head"][2] - 0.07, J["neck_01"]["head"][2]
    hip = J["pelvis"]["head"][2]
    chest = J["spine_03"]["head"][2]
    ankle = J["foot_l"]["head"][2]
    female = s["sex"] < 0.5
    kind, col, tex, *o = s["top"]
    o = o[0] if o else {}
    top_mat = c.mat("top", cloth(col, tex, pattern=o.get("pattern")))
    # trousers first: everything else hangs over them
    if s["bottom"]:
        bk, bc, bt = s["bottom"]
        loose = {"jeans": 0.010, "slacks": 0.016}[bk]
        bm_ = c.mat("bottom", cloth(bc, bt, fold=1.3))
        fit = lambda p, a, l: 0.006 + (loose + 0.012 * np.clip((J["calf_l"]["head"][2] + 0.1 - p[2]) / 0.4, 0, 1)) * np.clip((hip + 0.06 - p[2]) / 0.16, 0.25, 1)  # noqa: E731
        c.garment(bm_, region="legs", legs=(waist + 0.02, ankle + 0.006), fit=fit, looseness=5, density=0.9, flare=0)
        belt = c.garment(c.mat("belt", SOLID("#2a1c14", 0.45, tex="leather")), region="legs", legs=(waist + 0.022, waist - 0.014), off=0.017, looseness=2, density=0.6) if kind in ("shirt", "tee") and s["jacket"] and s["jacket"][0] not in ("coat",) else None
        if belt:
            p, n = c.front(belt, 0, waist + 0.004, 0.003)
            k = Kit("b")
            k.prism(kit.rounded(4.6, 3.6, 0.5, 3), 0.4, [v * 100 for v in p], "steel", (90, 0, 0), bevel=0.08, holes=[kit.rounded(3.4, 2.4, 0.3, 3)])
            c.add_kit(k, c.mat("metal", SOLID("#c9c3b4", 0.28, 1.0)), 0.5)
    sleeve = {"tee": 0.30, "dress": 0.42}.get(kind, 0.97)
    skirt = o.get("skirt")
    if skirt:
        length = J["calf_l"]["head"][2] + (skirt - 0.42) * 0.9
        c.garment(top_mat, "helper-skirt", region="legs", legs=(waist + 0.05, length), off=0.012, looseness=4, flare=0.05, density=0.9)
    hem = {"hoodie": crotch + 0.05, "tunic": crotch - 0.06, "dress": waist + 0.0, "turtleneck": crotch + 0.04}.get(kind, crotch + 0.03)
    if kind in ("shirt", "tee", "blouse") and s["bottom"]:
        hem = waist - 0.015  # tucked in
    off = {"hoodie": 0.022, "turtleneck": 0.010, "tee": 0.010, "tunic": 0.014}.get(kind, 0.009)
    nl = {"tee": (0.071, 0.012), "blouse": (0.066, 0.055), "dress": (0.080, 0.045), "tunic": (0.072, 0.035), "shirt": (0.056, 0.0), "hoodie": (0.062, 0.01), "turtleneck": (0.056, 0.0)}[kind]
    tight = lambda p, a, l: off * (0.65 if p[2] < waist + 0.03 and kind in ("shirt", "tee", "blouse") else 1)  # noqa: E731
    top = c.garment(top_mat, hem=hem, sleeve=sleeve, neckline=nl, fit=tight, looseness=7 if kind == "hoodie" else 5)
    if kind in ("shirt", "blouse"):
        z0 = neck - (0.035 if kind == "blouse" else 0)
        if kind == "shirt":
            c.collar(top_mat, [(-0.012, 0.004), (0.030, 0.006), (0.034, 0.010), (0.012, 0.020), (-0.004, 0.026)], 14, 346)
        c.patch(top, top_mat, lambda u, t: ((u - 0.5) * 0.032, waist + 0.02 + t * (z0 - 0.045 - waist)), 3, 12, 0.003, 0.002)
        c.buttons(top, [(0, waist + 0.06 + i * 0.075) for i in range(5)], c.mat("button", SOLID("#e8e2d2", 0.35)))
    if kind == "turtleneck":
        c.collar(top_mat, [(-0.03, 0.010), (0.01, 0.010), (0.050, 0.010), (0.056, 0.014), (0.030, 0.020), (0.010, 0.020)], closed=True, n=32)
    if kind == "hoodie":
        c.collar(top_mat, [(-0.075, 0.020), (-0.030, 0.022), (0.000, 0.026), (0.008, 0.034), (-0.002, 0.043), (-0.030, 0.045), (-0.055, 0.038)], closed=True, n=34, tilt=0.8)
        c.collar(top_mat, [(0.012, 0.030), (0.020, 0.055), (-0.015, 0.082), (-0.075, 0.088), (-0.125, 0.066), (-0.150, 0.030)], 88, 272, n=22)
        cream = c.mat("cord", SOLID("#d9d4c6", 0.8, tex="fabric_weave"))
        for sx in (-1, 1):
            k = Kit("c")
            pts = [c.front(top, sx * (0.030 + 0.006 * math.sin(t * 5)), neck - 0.035 - t * 0.14, 0.008)[0] * 100 for t in np.linspace(0, 1, 8)]
            k.tube(smooth_curve(pts, 3), 0.28, "ivory", 6)
            c.add_kit(k, cream, 0.5)
        c.patch(top, top_mat, lambda u, t: ((u - 0.5) * (0.27 - 0.09 * t), hem + 0.05 + t * 0.14), 9, 5, 0.008, 0.006)
    if o.get("bowtie"):
        p = c.neck_ring(0.002, 8, 0.018)[0]
        k = Kit("t")
        for sx in (-1, 1):
            k.loft([[(p[0] * 100 + sx * x, p[1] * 100 + y - 0.6, p[2] * 100 + zz) for y, zz in ((-t, -h), (t, -h), (t, h), (-t, h))] for x, h, t in ((0.3, 0.7, 0.5), (2.2, 1.6, 0.8), (4.6, 2.5, 0.6), (5.4, 2.3, 0.3))], "ivory")
        k.box((1.5, 1.5, 1.7), (p[0] * 100, p[1] * 100 - 0.8, p[2] * 100), "ivory", bevel=0.4)
        c.add_kit(k, c.mat("bow", cloth(o["bowtie"], "velvet", fold=0)), 1.0)
    # outer layer
    if s["jacket"]:
        jk, jc, jt, *jo = s["jacket"]
        jo = jo[0] if jo else {}
        if jo.get("waistcoat"):
            wm = c.mat("waistcoat", cloth(jo["waistcoat"], "fabric_twill", fold=0.6))
            wc = c.garment(wm, hem=waist - 0.06, sleeve=0.02, neckline=(0.066, 0.05), off=0.017, looseness=5, opening=[(waist + 0.10, 0.004), (chest - 0.02, 0.012), (neck - 0.02, 0.075)])
            c.buttons(wc, [(0.012, waist - 0.03 + i * 0.055) for i in range(4)], c.mat("brass", SOLID("#b38a3f", 0.35, 1.0)))
        jm = c.mat("jacket", cloth(jc, jt, pattern=jo.get("pattern"), fold=1.15))
        long_ = jo.get("hem")
        jh = crotch - 0.02 if jk == "blazer" else crotch + 0.055 if jk in ("denim", "biker") else crotch - 0.01
        gap = jo.get("open", 0.012)
        if jo.get("button"):
            opening = [(jh - 0.1, 0.03), (waist - 0.02, 0.004), (waist + 0.07, 0.004), (neck - 0.06, 0.062), (neck + 0.05, 0.085)]
            zb = waist + 0.07
        else:
            opening = [(jh - 0.1, gap), (waist, gap * 0.95), (chest, gap), (neck - 0.03, gap + 0.012), (neck + 0.05, 0.085)]
            zb = waist + 0.08
        extra = 0.010 if kind == "hoodie" else 0
        base_off = {"blazer": 0.024, "denim": 0.026, "biker": 0.026, "cardigan": 0.024, "coat": 0.030, "flannel": 0.024}[jk] + extra + (0.008 if jo.get("waistcoat") else 0)
        jf = lambda p, a, l: base_off * (0.85 if a > 0.5 else 1.0) + (0.010 if p[2] < waist else 0)  # noqa: E731
        if long_:  # skirt of a coat or long cardigan
            low = J["calf_l"]["head"][2] + (long_ - 0.42) * 0.9
            c.garment(jm, "helper-skirt", region="legs", legs=(waist - 0.015, low), off=base_off + 0.012, looseness=5, flare=0.05, opening=[(low - 0.05, gap + 0.02), (waist + 0.05, gap)])
        ja = c.garment(jm, hem=waist - 0.03 if long_ else jh, sleeve=0.99, neckline=(0.064, 0.0), fit=jf, looseness=7, opening=opening)
        zs, gs = [p[0] for p in opening], [p[1] for p in opening]
        g = lambda z: float(np.interp(z, zs, gs))  # noqa: E731
        if jk in ("blazer", "coat", "biker"):
            wide = {"blazer": 0.052, "coat": 0.070, "biker": 0.055}[jk]
            for sx in (-1, 1):
                def lapel(u, t, sx=sx):
                    z = zb + t * (neck - 0.018 - zb)
                    w = wide * min(1, t * 2.2) ** 0.8
                    if t > 0.80:
                        w *= 0.72
                    return sx * (g(z) - 0.004 + u * w), z + u * 0.012 * t
                c.patch(ja, jm, lapel, 5, 14, 0.007, 0.004)
            c.collar(jm, [(0.0, 0.026), (0.030, 0.022), (0.034, 0.028), (0.008, 0.044), (-0.022, 0.056)], 62, 298)
        else:
            zc = [(0.0, 0.022), (0.030, 0.020), (0.034, 0.026), (0.010, 0.040), (-0.012, 0.046)] if jk != "cardigan" else [(-0.012, 0.028), (0.004, 0.022), (0.008, 0.026), (-0.012, 0.036)]
            c.collar(jm, zc, 48, 312)
        if jk != "cardigan" and not long_ or jk == "coat":
            for sx in (-1, 1):  # hip pockets
                w = 0.075
                zz = jh + 0.075 if not long_ else waist - 0.10
                if not long_:
                    c.patch(ja, jm, lambda u, t, sx=sx: (sx * (0.075 + u * w * 1.5), zz + t * 0.045), 5, 3, 0.006, 0.004)
                if jk in ("denim", "flannel"):
                    c.patch(ja, jm, lambda u, t, sx=sx: (sx * (0.075 + u * 0.10), chest - 0.005 + t * (0.03 + 0.012 * abs(u - 0.5) * 2)), 5, 3, 0.007, 0.004)
        if jk in ("denim", "flannel", "cardigan"):
            bz = np.arange(waist - 0.01 if not long_ else waist, neck - 0.08, 0.075)
            c.buttons(ja, [(g(z) + 0.014, z) for z in bz], c.mat("jbutton", SOLID("#b08d57" if jk == "denim" else "#2b221c", 0.35, 1.0 if jk == "denim" else 0.0)))
        if jo.get("button"):
            c.buttons(ja, [(0.012, waist + 0.045)], c.mat("jbutton", SOLID("#1b1b20", 0.3)), 0.010)
        if jk == "biker":
            zm = c.mat("metal", SOLID("#c9c3b4", 0.28, 1.0))
            k = Kit("z")
            for sx in (-1, 1):
                pts = [c.front(ja, sx * (g(z) + 0.002), z, 0.004)[0] * 100 for z in np.linspace(jh + 0.01, zb, 10)]
                k.tube(smooth_curve(pts, 2), 0.32, "steel", 5)
            c.add_kit(k, zm, 0.4)
    c.flush()
    shoes(c, *s["shoes"])


def shoes(c, kind, color):
    main = c.mat("shoe", SOLID(color, 0.42 if kind in ("oxford", "flat") else 0.65, tex="leather"))
    sole = c.mat("sole", SOLID("#e9e6de" if kind == "sneaker" else "#1c1917", 0.7))
    body = c.V[c.body]
    for s, sx in (("l", 1), ("r", -1)):
        foot = body[(body[:, 2] < 0.11) & (body[:, 0] * sx > 0)]
        ank = np.array(c.J[f"foot_{s}"]["head"])
        toe = np.array(c.J[f"ball_{s}"]["tail"])
        d = (toe - ank) * [1, 1, 0]
        d /= np.linalg.norm(d)
        side = np.array([d[1], -d[0], 0])
        along, across = foot @ d, foot @ side
        a0, a1 = along.min() - 0.006, along.max() + 0.012
        mid = across[(along > np.percentile(along, 30))].mean() * 0.5 + ank @ side * 0.5
        L, W = a1 - a0, (np.percentile(across, 98) - np.percentile(across, 2)) + 0.012
        P = lambda t, w, z: d * (a0 + t * L) + side * (mid + w * W) + np.array([0, 0, z])  # noqa: E731
        heel = {"sneaker": 0.026, "oxford": 0.022, "boot": 0.028, "flat": 0.012}[kind]
        front = heel * (0.85 if kind == "sneaker" else 0.45)
        shaft = {"sneaker": 0.095, "oxford": 0.085, "boot": 0.15, "flat": 0.055}[kind]
        # half widths along the foot, heel to toe
        T = [0.0, 0.05, 0.16, 0.32, 0.5, 0.68, 0.82, 0.93, 0.985, 1.0]
        H = [0.05, 0.30, 0.37, 0.36, 0.40, 0.49, 0.47, 0.36, 0.18, 0.04]
        top = [shaft * 0.9, shaft, shaft * 1.0, shaft * 0.93, 0.074, 0.060, 0.050, 0.044, 0.036, 0.026]
        off = [0, 0, 0, 0.0, 0.02, 0.04, 0.045, 0.03, 0.02, 0.02]
        n = 14
        rings, low = [], []
        for t, h, z, o in zip(T, H, top, off):
            base_z = heel + (front - heel) * np.clip((t - 0.3) / 0.35, 0, 1)
            r = []
            for q in np.linspace(0, math.pi, n):
                cs, sn = math.cos(q), math.sin(q)
                r.append(P(t, o * -1 + h * np.sign(cs) * abs(cs) ** 0.7, base_z + (z - base_z) * sn**0.75))
            rings.append(r)
            low.append((t, h, o, base_z))
        V = [p for r in rings for p in r]
        F = [[j * n + i, j * n + i + 1, (j + 1) * n + i + 1, (j + 1) * n + i] for j in range(len(rings) - 1) for i in range(n - 1)]
        F += [list(range(n)), list(range((len(rings) - 1) * n, len(rings) * n))]
        ob_w = c.skin(np.array(V))
        c.add(V, c.oriented(V, F), main, 0.9, ob_w)
        out = [(t, -o + h * 1.06) for t, h, o, _ in low] + [(t, -o - h * 1.06) for t, h, o, _ in low[::-1]]
        bz = [z for *_, z in low] + [z for *_, z in low[::-1]]
        m = len(out)
        g = lambda t: 0.0 if t < 0.3 or t > 0.42 or kind == "sneaker" else heel * 0.55  # noqa: E731  (raised instep)
        V = [P(t, w, z + 0.003) for (t, w), z in zip(out, bz)] + [P(t, w, g(t)) for t, w in out]
        F = [[i, (i + 1) % m, m + (i + 1) % m, m + i] for i in range(m)] + [[i, i + 1, m - 2 - i, m - 1 - i] for i in range(m // 2 - 1)] + [[m + i, m + i + 1, 2 * m - 2 - i, 2 * m - 1 - i] for i in range(m // 2 - 1)]
        ob = c.add(V, c.oriented(V, F), sole, 0.6, c.skin(np.array(V)))
        ob.data.set_sharp_from_angle(angle=math.radians(40))
        if kind in ("sneaker", "boot"):  # ankle opening and laces
            k = Kit("l")
            for i in range(4):
                t = 0.42 + i * 0.065
                z = float(np.interp(t, T, top)) + 0.002
                k.tube(smooth_curve([P(t, -0.2, z - 0.012) * 100, P(t, 0, z + 0.001) * 100, P(t, 0.2, z - 0.012) * 100], 4), 0.28, "ivory", 5)
            c.add_kit(k, c.mat("lace", SOLID("#efece4" if kind == "sneaker" else "#c9b18a", 0.8)), 0.4)
        k = Kit("a")  # shaft around the ankle
        ring = lambda z, r: [tuple(np.array([ank[0] + r * math.cos(a), ank[1] + 0.004 + r * 1.12 * math.sin(a), z]) * 100) for a in np.linspace(0, 2 * math.pi, 18, endpoint=False)]  # noqa: E731
        if kind != "flat":
            k.loft([ring(shaft * 0.55, 0.043), ring(shaft, 0.046), ring(shaft + 0.02, 0.047), ring(shaft + 0.018, 0.041)], "ivory", cap=False)
            c.add_kit(k, main, 0.7)


# ------------------------------------------------------------------ hair and accessories


def build_hair(c):
    s = c.s
    style = s["style"]
    neutral = human.to_world(human.base()[0])
    f = c.F["body"][0]
    head = np.zeros(len(c.V), bool)
    head[c.body] = neutral[c.body, 2] > 0.62
    mask = (human.hair_field(neutral, style == "balding") > 0) & head
    n = c.normals()
    hm = c.mat("hair", dict(kind="cloth", tex="hair", tile=0.2, color=s["hair"], rough=0.68 if style != "slick" else 0.42, hair=42.0))
    skull = c.body_bvh
    r = np.random.default_rng(int(c.id[1:]))
    top = c.V[c.body, 2].max()
    ctr = np.array(c.head_c)
    ear_z = float(np.interp(0.72, [0.6975, 0.8404], [c.J["head"]["head"][2], c.J["head"]["tail"][2]]))
    chin = c.V[c.body][np.argmin(np.abs(neutral[c.body, 2] - 0.6327) + np.abs(neutral[c.body, 0]) * 3 + (neutral[c.body, 1] > -0.12)), 2]

    # cap that hides the scalp; a crop is short enough to live in the texture alone
    thick = {"crop": 0.006, "balding": 0.006, "slick": 0.012, "bun": 0.012, "messy": 0.012, "long": 0.013, "bob": 0.015, "curly": 0.016, "afro": 0.020, "cap": 0.006}[style]
    sel = mask[f].all(1)
    idx, inv = np.unique(f[sel], return_inverse=True)
    q = inv.reshape(-1, 4)
    edge = np.zeros(len(idx))
    cnt = {}
    for face in q:
        for a, b in zip(face, np.roll(face, -1)):
            cnt[(min(a, b), max(a, b))] = cnt.get((min(a, b), max(a, b)), 0) + 1
    rim = {v for e, k in cnt.items() if k == 1 for v in e}
    dist = np.full(len(idx), 9)
    dist[list(rim)] = 0
    for _ in range(4):
        for face in q:
            dist[face] = np.minimum(dist[face], dist[face].min() + 1)
    P = c.V[idx] + n[idx] * (thick * np.interp(dist, [0, 1, 2, 4], [0.05, 0.5, 0.85, 1.0]) + 0.0012)[:, None]
    P += n[idx] * r.uniform(-1, 1, len(idx))[:, None] * (0.0012 if style == "crop" else 0.0022)
    rel = P - ctr
    uv = np.stack([np.arctan2(rel[:, 0], rel[:, 1]) / (2 * math.pi) * 1.0 + 0.5, rel[:, 2] * 1.2], 1)
    if style not in ("crop", "cap"):
        c.add(P, q, hm, 1.6, rigid="head", paint=uv[q].reshape(-1, 2))

    verts, faces, paint, weight = [], [], [], []

    def lock(path, width, flat=0.38, taper=(0.55, 1.0, 1.0, 0.75, 0.12), up=None, w=None, S=5):
        """One strand group: an elliptical tube along the path."""
        path = np.asarray(path)
        m = len(path)
        T = np.gradient(path, axis=0)
        T /= np.maximum(np.linalg.norm(T, axis=1, keepdims=True), 1e-9)
        wid = np.interp(np.linspace(0, 1, m), np.linspace(0, 1, len(taper)), taper) * width
        base = len(verts)
        shape = [(math.cos(a), math.sin(a) * flat) for a in np.linspace(0, 2 * math.pi, S, endpoint=False)]
        phase = r.uniform(0, 5)
        for i, p in enumerate(path):
            out = p - ctr if up is None else np.asarray(up[i])
            out = out - T[i] * (out @ T[i])
            out /= max(np.linalg.norm(out), 1e-9)
            sidev = np.cross(T[i], out)
            for a, b in shape:
                verts.append(p + sidev * a * wid[i] + out * b * wid[i])
                weight.append(0.0 if w is None else w(p))
        for i in range(m - 1):
            for j in range(S):
                k = (j + 1) % S
                faces.append([base + i * S + j, base + i * S + k, base + (i + 1) * S + k, base + (i + 1) * S + j])
                paint.extend([(phase + j / S * 0.25, i / m), (phase + (j + 1) / S * 0.25, i / m), (phase + (j + 1) / S * 0.25, (i + 1) / m), (phase + j / S * 0.25, (i + 1) / m)])
        faces.append([base + (m - 1) * S + j for j in range(S)])
        paint.extend([(phase, 1.0)] * S)

    from mathutils.kdtree import KDTree

    near_skin = KDTree(len(c.body))
    for i in c.body:
        near_skin.insert(tuple(c.V[i]), int(i))
    near_skin.balance()
    inside = human.hair_field(neutral, style == "balding") > -0.006

    def comb(start, direction, length, lift, steps=8, gravity=0.0, wave=0.0, hold=1.0, stay=False, goal=None, cling=False):
        """Grows a path over the skull; `direction(p)` steers it, gravity takes over once it leaves the head."""
        p = np.array(start, float)
        path = [p.copy()]
        st = length / steps
        for i in range(steps):
            t = (i + 1) / steps
            h, nn, _, _ = skull.find_nearest(Vector(p))
            nn = np.array(nn)
            d = np.asarray(direction(p, t), float)
            d = d - nn * (d @ nn) * (hold if (p - np.array(h)) @ nn < 0.03 else 0)
            d /= max(np.linalg.norm(d), 1e-9)
            d = d + np.array([0, 0, -gravity * t]) + r.normal(0, wave, 3)
            d /= max(np.linalg.norm(d), 1e-9)
            p = p + d * st
            h, nn, _, _ = skull.find_nearest(Vector(p))
            gap = (Vector(p) - h).dot(nn)
            want = lift(t) if callable(lift) else lift
            if gap < want or cling and p[2] > ear_z:
                p = np.array(h + nn * want)
            if (stay and not inside[near_skin.find(tuple(p))[1]] or goal is not None and np.linalg.norm(goal - p) < 0.018) and len(path) > 2:
                break
            path.append(p.copy())
        return path

    roots = idx[dist >= 1]
    R, RN = c.V[roots], n[roots]
    pick = lambda k, cond=None: r.choice(np.where(cond if cond is not None else np.ones(len(roots), bool))[0], k, replace=k > (cond.sum() if cond is not None else len(roots)))  # noqa: E731
    if style == "slick":
        for i in pick(120, R[:, 2] > ear_z + 0.03):
            lock(comb(R[i], lambda p, t: np.array([np.sign(p[0]) * 0.12, 1.0, 0.25 if p[1] < ctr[1] else -0.9]), r.uniform(0.09, 0.14), thick + r.uniform(0, 0.004), stay=True, cling=True), r.uniform(0.009, 0.014), 0.2, (0.7, 1, 1, 0.9, 0.5))
    elif style == "messy":
        for i in pick(150):
            a = r.uniform(-0.8, 0.8)
            lock(comb(R[i], lambda p, t: np.array([0.55 + a, -0.5 + a * 0.5, 0.55]) if p[2] > ear_z + 0.05 else np.array([0.2 * a, 0.35, -1]), r.uniform(0.045, 0.075), lambda t: thick + 0.016 * t, 6, wave=0.22, hold=0.6, stay=R[i][2] < ear_z + 0.06), r.uniform(0.006, 0.010), 0.4)
    elif style in ("bun", "long", "bob"):
        back = lambda p: np.array([0, 1.0, 0.0])  # noqa: E731
        if style == "bun":
            knot = np.array([0, c.V[roots][:, 1].max() + 0.022, ear_z + 0.075])
            for i in pick(100):
                lock(comb(R[i], lambda p, t: knot - p, np.linalg.norm(knot - R[i]) * 1.25, thick + r.uniform(0, 0.003), 10, goal=knot, cling=np.linalg.norm(knot - R[i]) > 0.05), r.uniform(0.009, 0.013), 0.2, (0.7, 1, 1, 0.9, 0.7))
            for k in range(16):
                a0, tilt = r.uniform(0, 6.28), r.uniform(-0.9, 0.9)
                M = np.array(rot((math.degrees(tilt), r.uniform(-50, 50), 0)).to_3x3())
                lock([knot + M @ np.array([0.030 * math.cos(a0 + t), 0.014 * math.sin(3 * t), 0.030 * math.sin(a0 + t)]) for t in np.linspace(0, 4.6, 14)], 0.0105, 0.6, up=[M @ np.array([math.cos(a0 + t), 0, math.sin(a0 + t)]) for t in np.linspace(0, 4.6, 14)])
        else:
            outer = BVHTree.FromPolygons([tuple(v) for g in c.garments for v in g[0]], [[i + o for i in q_] for g, o in zip(c.garments, np.cumsum([0] + [len(g[0]) for g in c.garments[:-1]])) for q_ in g[1]])
            neck = np.array(c.J["neck_01"]["head"])
            wt = lambda p: float(np.clip((chin - 0.02 - p[2]) / 0.14, 0, 1)) * 0.85  # noqa: E731
            steer = lambda p, t: np.array([math.copysign(1.0, p[0]), 0.55 if p[1] > ctr[1] - 0.05 else 0.25, -0.2]) if p[2] > ear_z + 0.05 else np.array([0, 0.25, -1.0])  # noqa: E731
            for i in pick(135 if style == "long" else 125, R[:, 2] > ear_z + 0.01):
                path = comb(R[i], steer, 0.24, lambda t: thick + 0.003 + r.uniform(0, 0.006), 11, wave=0.02, cling=True)
                path = [p for p in path if p[2] > ear_z - 0.012]
                for p in path:
                    if p[1] < ctr[1] - 0.03 and p[2] < ear_z + 0.075:  # keep the face clear
                        p[0] = math.copysign(max(abs(p[0]), 0.071), p[0])
                e, sx = path[-1], math.copysign(1.0, path[-1][0])
                if style == "bob":
                    drop_ = chin - 0.004 + r.uniform(-0.006, 0.006)
                    path += [np.array([e[0] * 1.06, e[1], (e[2] + drop_) / 2]), np.array([e[0] * 1.0, e[1] - 0.004 * (e[1] < ctr[1]), drop_ + 0.012]), np.array([e[0] * 0.93, e[1], drop_])]
                else:
                    front = e[1] < ctr[1] + 0.012
                    x1 = sx * r.uniform(0.058, 0.098) if front else np.clip(e[0] * 1.2, -0.10, 0.10)
                    tip = c.J["spine_03"]["head"][2] + r.uniform(-0.03, 0.02) + (0.0 if front else -0.03)
                    y1 = neck[1] + (-0.080 if front else 0.075)
                    path.append(np.array([(e[0] + x1) / 2 + sx * 0.004, (e[1] * 0.6 + y1 * 0.4), (e[2] + neck[2]) / 2 + 0.01]))
                    path.append(np.array([x1, y1, neck[2] + 0.006]))
                    for zz in np.linspace(neck[2] - 0.05, tip, 4):
                        q_ = c.front(outer, x1 * (1.0 + 0.10 * (neck[2] - zz) / 0.2), zz, 0.010 + r.uniform(0, 0.006), back=not front)[0]
                        path.append(np.array([q_[0], min(q_[1], y1 + 0.01) if front else max(q_[1], y1 - 0.01), zz]))
                lock(smooth_curve(path, 1 if style == "bob" else 1), r.uniform(0.011, 0.016), 0.30, (0.6, 1, 1, 1, 0.8 if style == "bob" else 0.4), w=wt)
    elif style in ("curly", "afro"):
        size, reach = (0.013, 0.018) if style == "curly" else (0.015, 0.045)
        for i in pick(230 if style == "curly" else 190):
            shape_ = np.clip((R[i][2] - ear_z) / 0.10, 0.25, 1)
            for layer in range(1 if style == "curly" else 2):
                base = R[i] + RN[i] * (thick * 0.6 + reach * shape_ * (0.35 + 0.65 * (layer + r.uniform(0, 0.4)) / (1 if style == "curly" else 2)))
                a = RN[i]
                b = np.cross(a, r.normal(size=3))
                b /= np.linalg.norm(b)
                cc = np.cross(a, b)
                k0 = r.uniform(0, 6.28)
                turn = 5.2 if style == "curly" else 4.4
                lock([base + size * (b * math.cos(k0 + t) + cc * math.sin(k0 + t)) + a * 0.0022 * (t - 2.5) for t in np.linspace(0, turn, 7)], size * 0.52, 0.8, (0.6, 1, 1, 0.5), up=[a] * 7)
    if verts:
        W = np.zeros((len(verts), len(c.names)))
        wv = np.array(weight)
        W[:, c.names.index("head")] = 1 - wv
        W[:, c.names.index("spine_03")] = wv
        c.add(verts, faces, hm, 1.0, W, paint=paint)

    # moustache
    if s.get("moustache"):
        verts, faces, paint, weight = [], [], [], []
        face = lambda x, z, off: np.array((lambda h: h[0] + h[1] * off)(skull.ray_cast(Vector((x, -0.6, z)), Vector((0, 1, 0)))[:2]))  # noqa: E731
        lip = c.V[c.body][(np.abs(neutral[c.body, 0]) < 0.002) & (np.abs(neutral[c.body, 2] - 0.6695) < 0.0016) & (neutral[c.body, 1] < -0.155)]
        zl = lip[:, 2].mean()
        for sx in (-1, 1):
            for k in range(26):
                x0 = r.uniform(0.001, 0.017)
                z0 = zl + r.uniform(0.002, 0.009) * (1 - x0 * 20)
                pts = [face(sx * (x0 + t * 0.016), z0 - t * (0.006 + 0.35 * x0) * s["moustache"], 0.003 + 0.0035 * math.sin(math.pi * min(1, t + 0.25))) for t in np.linspace(0, 1, 5)]
                lock(pts, 0.0027 * s["moustache"] ** 0.5, 0.7, up=[np.array([0, -1, 0.2])] * 5)
        P = np.array(verts)
        near = np.array([np.argmin(((c.V[c.body] - p) ** 2).sum(1)) for p in P])
        c.add(P, faces, hm, 1.2, rigid="head", keys={k: d[c.body][near] for k, d in c.keys.items()}, paint=paint)


def accessories(c):
    s = c.s
    el, er = c.J_eye("l"), c.J_eye("r")
    if s.get("glasses"):
        frame = c.mat("glasses", SOLID(s["glasses"], 0.3, 1.0 if s["glasses"] == "#b08a3e" else 0.0))
        k = Kit("g")
        brow = c.front(c.body_bvh, 0, (el[2] + 0.004), 0)[0]
        y = min(c.front(c.body_bvh, el[0], el[2] + 0.014, 0)[0][1], c.front(c.body_bvh, el[0], el[2] - 0.016, 0)[0][1]) - 0.008
        rad = 0.0225
        for e, sx in ((el, 1), (er, -1)):
            ring = [((e[0] * 1.06 + rad * 1.12 * math.cos(a)) * 100, (y + 0.10 * max(0, abs(e[0] + rad * math.cos(a)) - 0.035)) * 100, (e[2] - 0.003 + rad * 0.92 * math.sin(a)) * 100) for a in np.linspace(0, 2 * math.pi, 26, endpoint=False)]
            k.tube(ring, 0.17 if s["glasses"] != "#b08a3e" else 0.11, "steel", 6, closed=True)
            ear = np.array([sx * 0.0765, c.J["head"]["head"][1] + 0.012, el[2] + 0.004])
            h = c.body_bvh.ray_cast(Vector((sx * 0.3, ear[1] - 0.03, ear[2] + 0.004)), Vector((-sx, 0, 0)))[0]
            tx = abs(h.x) + 0.003 if h else 0.078
            x0 = abs(e[0]) * 1.06 + rad * 1.12
            k.tube([(sx * x0 * 100, (y + 0.004) * 100, (el[2] + 0.004) * 100), (sx * (tx + 0.001) * 100, (y + 0.030) * 100, (el[2] + 0.005) * 100), (sx * tx * 100, (ear[1] - 0.01) * 100, (el[2] + 0.005) * 100), (sx * (tx - 0.002) * 100, (ear[1] + 0.02) * 100, (el[2] - 0.012) * 100)], 0.13, "steel", 6)
        gap = abs(el[0]) * 1.06 - rad * 1.12
        k.tube([(-gap * 100, y * 100, (el[2] + 0.004) * 100), (0, (min(y, brow[1]) - 0.003) * 100, (el[2] + 0.007) * 100), (gap * 100, y * 100, (el[2] + 0.004) * 100)], 0.15, "steel", 6)
        c.add_kit(k, frame, 0.6, rigid="head")
    gold = lambda: c.mat("gold", SOLID("#e3b04b", 0.25, 1.0, tex="metal_polished"))  # noqa: E731
    if s.get("earrings"):
        k = Kit("e")
        neutral = human.to_world(human.base()[0])[c.body]
        lobe = c.V[c.body][np.argmin(neutral[:, 2] + 10 * (neutral[:, 0] < 0.0715) + 10 * (np.abs(neutral[:, 1] + 0.055) > 0.02) + 10 * (neutral[:, 2] < 0.688))]
        for sx in (-1, 1):
            k.torus(1.0, 0.13, (sx * (lobe[0] + 0.001) * 100, lobe[1] * 100, lobe[2] * 100 - 0.9), "gold", (90, 0, 90), seg=20, rseg=6)
        c.add_kit(k, gold(), 0.5, rigid="head")
    if s.get("chain"):
        tree = BVHTree.FromPolygons([tuple(v) for v in c.garments[-2][0]], c.garments[-2][1])
        nz = c.J["neck_01"]["head"][2]
        pts = [np.array(p) for p in c.neck_ring(-0.012, 12, 0.012, a0=100, a1=260)]
        fr = [c.front(tree, x, nz - d, 0.004)[0] for x, d in ((-0.058, 0.028), (-0.046, 0.066), (-0.024, 0.092), (0, 0.10), (0.024, 0.092), (0.046, 0.066), (0.058, 0.028))]
        k = Kit("n")
        k.tube(smooth_curve([p * 100 for p in [*fr[::-1], *pts]][::1], 4, closed=True), 0.24, "gold", 6, closed=True)
        c.add_kit(k, gold(), 0.5)
    if s["style"] == "cap":
        capm = c.mat("cap", cloth("#2f4a3a", "fabric_twill", fold=0.3))
        neutral = human.to_world(human.base()[0])
        f = c.F["body"][0]
        zc = 0.768
        m = np.zeros(len(c.V), bool)
        m[c.body] = neutral[c.body, 2] > zc - 0.10 * np.clip(neutral[c.body, 1] + 0.10, 0, 0.12)
        sel = m[f].all(1)
        idx, inv = np.unique(f[sel], return_inverse=True)
        q = inv.reshape(-1, 4)
        n = c.normals()[idx]
        P = c.V[idx] + n * 0.013
        up = np.clip((P[:, 2] - P[:, 2].min()) / (np.ptp(P[:, 2])), 0, 1)
        P[:, 2] += 0.014 * up
        for _ in range(3):
            Q = P.copy()
            for face in q:
                Q[face] = Q[face] * 0.7 + P[face].mean(0) * 0.3
            P = Q
        cnt = {}
        for face in q:
            for a, b in zip(face, np.roll(face, -1)):
                cnt[(min(a, b), max(a, b))] = cnt.get((min(a, b), max(a, b)), 0) + 1
        edge = np.array(sorted({v for e, k in cnt.items() if k == 1 for v in e}))
        A_ = np.stack([np.ones(len(edge)), P[edge, 1], P[edge, 1] ** 2], 1)
        P[edge, 2] = A_ @ np.linalg.lstsq(A_, P[edge, 2], rcond=None)[0]
        c.add(P, q, capm, 1.2, rigid="head")
        rimz = P[P[:, 1] < c.head_c[1] - 0.06][:, 2].min()
        k = Kit("v")
        y0 = P[:, 1].min()
        secs = []
        for t in np.linspace(0, 1, 6):
            hw = 0.078 * math.sqrt(max(0.02, 1 - (t * 0.93) ** 2))
            secs.append([(x * hw * 100, (y0 + 0.030 - t * 0.085 + 0.03 * abs(x) ** 2 * (1 - t)) * 100, (rimz + 0.010 - 0.016 * t - 0.018 * x * x + dz) * 100) for x, dz in [(u, 0.002) for u in np.linspace(-1, 1, 9)] + [(u, -0.002) for u in np.linspace(1, -1, 9)]])
        k.loft(secs, "ivory")
        k.torus(0.5, 0.35, (0, c.head_c[1] * 100, P[:, 2].max() * 100 - 0.1), "ivory", seg=10, rseg=6)
        c.add_kit(k, capm, 1.0, rigid="head")


# ------------------------------------------------------------------ assembly


FAST = os.environ.get("PSE_FAST")  # half-size bakes for previews


def assemble(c, size=1024 if FAST else 2048):
    """Joins the pieces, packs one atlas, bakes it and skins the result to the armature."""
    ops, ctx = bpy.ops, bpy.context
    n = 0
    W, K, ranges = [], {k: [] for k in EXPRESSIONS}, []
    for p in c.parts:
        ob, me = p["ob"], p["ob"].data
        nv = len(me.vertices)
        W.append(p["w"])
        for k in EXPRESSIONS:
            K[k].append(p["keys"][k] if p["keys"] else np.zeros((nv, 3)))
        uv = me.uv_layers.new(name="Atlas")
        me.uv_layers.active = uv
        ctx.view_layer.objects.active = ob
        ops.object.select_all(action="DESELECT")
        ob.select_set(True)
        if p["unwrap"]:
            ops.object.mode_set(mode="EDIT")
            ops.mesh.select_all(action="SELECT")
            ops.uv.smart_project(angle_limit=math.radians(66), island_margin=0.0)
            ops.object.mode_set(mode="OBJECT")
            uv = me.uv_layers["Atlas"]
        else:
            buf = np.zeros(len(me.loops) * 2)
            me.uv_layers["Paint"].data.foreach_get("uv", buf)
            uv.data.foreach_set("uv", buf)
        buf = np.zeros(len(me.loops) * 2)
        uv.data.foreach_get("uv", buf)
        U = buf.reshape(-1, 2)
        a3 = sum(f.area for f in me.polygons)
        me.calc_loop_triangles()
        tl = np.zeros(len(me.loop_triangles) * 3, int)
        me.loop_triangles.foreach_get("loops", tl)
        q0, q1, q2 = U[tl.reshape(-1, 3)].transpose(1, 0, 2)
        a2 = np.abs((q1 - q0)[:, 0] * (q2 - q0)[:, 1] - (q1 - q0)[:, 1] * (q2 - q0)[:, 0]).sum() / 2
        U = U * (p["density"] * math.sqrt(a3 / max(a2, 1e-12)))
        uv.data.foreach_set("uv", U.ravel())
        n += nv
    ops.object.select_all(action="DESELECT")
    for p in c.parts:
        p["ob"].select_set(True)
    ctx.view_layer.objects.active = c.parts[0]["ob"]
    ops.object.join()
    ob = ctx.view_layer.objects.active
    ob.name = ob.data.name = c.id
    me = ob.data
    me.uv_layers.active = me.uv_layers["Atlas"]
    ops.object.mode_set(mode="EDIT")
    ops.mesh.select_all(action="SELECT")
    ops.uv.select_all(action="SELECT")
    ops.uv.pack_islands(rotate=True, margin=0.0022, scale=True)
    ops.object.mode_set(mode="OBJECT")
    W, K = np.concatenate(W), {k: np.concatenate(v) for k, v in K.items()}
    assert len(W) == len(me.vertices)
    # bake
    sc = ctx.scene
    sc.render.engine = "CYCLES"
    sc.cycles.use_denoising = False
    sc.render.bake.margin = 10
    sc.world = sc.world or bpy.data.worlds.new("w")
    sc.world.light_settings.distance = 0.25
    maps = {}
    for name, mode, samples in (("albedo", "EMIT", 4), ("mask", "EMIT", 1), ("normal", "NORMAL", 4), ("ao", "AO", 10 if FAST else 40)):
        n = size // 2 if name == "ao" else size  # occlusion is soft, half size is plenty
        img = bpy.data.images.new(f"{c.id}_{name}", n, n, alpha=False, float_buffer=name in ("normal",))
        img.colorspace_settings.name = "sRGB" if name == "albedo" else "Non-Color"
        for m in me.materials:
            nt = m.node_tree
            src = nt.nodes["pass_" + name] if name in ("albedo", "mask") else nt.nodes["pass_surface"]
            nt.links.new(src.outputs[0], nt.nodes["out"].inputs[0])
            nt.nodes["target"].image = img
            nt.nodes.active = nt.nodes["target"]
        sc.cycles.samples = samples
        ops.object.bake(type=mode)
        a = np.zeros(n * n * 4, np.float32)
        img.pixels.foreach_get(a)
        maps[name] = a.reshape(n, n, 4)[::-1, :, :3]
    from PIL import Image

    ao = np.asarray(Image.fromarray(maps["ao"][..., 0]).resize((size, size), Image.BICUBIC)).clip(0, 1)
    alb = np.clip(maps["albedo"] * (0.62 + 0.38 * ao[..., None] ** np.array([0.85, 1.0, 1.05])), 0, 1)
    out = TEX / "Characters"
    out.mkdir(parents=True, exist_ok=True)
    im8 = lambda a: Image.fromarray((np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8))  # noqa: E731
    im8(alb).save(out / f"{c.id}_A.jpg", quality=92, subsampling=0)
    im8(maps["normal"]).save(out / f"{c.id}_N.jpg", quality=94, subsampling=0)
    im8(np.dstack([maps["mask"][..., 0], ao, np.zeros_like(ao), 1 - maps["mask"][..., 2]])).resize((size // 2, size // 2), Image.LANCZOS).save(out / f"{c.id}_M.png")
    # final material
    me.materials.clear()
    me.polygons.foreach_set("material_index", [0] * len(me.polygons))
    fm = bpy.data.materials.new(c.id)
    fm.use_nodes = True
    nt = fm.node_tree
    b = nt.nodes["Principled BSDF"]
    t = {}
    for suf, srgb in (("A.jpg", 1), ("N.jpg", 0), ("M.png", 0)):
        x = nt.nodes.new("ShaderNodeTexImage")
        x.image = bpy.data.images.load(str(out / f"{c.id}_{suf}"))
        x.image.colorspace_settings.name = "sRGB" if srgb else "Non-Color"
        t[suf[0]] = x
    nt.links.new(t["A"].outputs[0], b.inputs["Base Color"])
    nm = nt.nodes.new("ShaderNodeNormalMap")
    nt.links.new(t["N"].outputs[0], nm.inputs["Color"])
    nt.links.new(nm.outputs[0], b.inputs["Normal"])
    sep, inv = nt.nodes.new("ShaderNodeSeparateColor"), nt.nodes.new("ShaderNodeMath")
    inv.operation = "SUBTRACT"
    inv.inputs[0].default_value = 1
    nt.links.new(t["M"].outputs[0], sep.inputs[0])
    nt.links.new(sep.outputs[0], b.inputs["Metallic"])
    nt.links.new(t["M"].outputs[1], inv.inputs[1])
    nt.links.new(inv.outputs[0], b.inputs["Roughness"])
    me.materials.append(fm)
    for l in [u for u in me.uv_layers if u.name != "Atlas"]:
        me.uv_layers.remove(me.uv_layers["Paint"])
    # skin
    cut = np.sort(W, 1)[:, -4][:, None]
    W[W < cut] = 0
    W /= W.sum(1, keepdims=True)
    for j, name in enumerate(c.names):
        g = ob.vertex_groups.new(name=name)
        for i in np.where(W[:, j] > 0.004)[0]:
            g.add([int(i)], float(W[i, j]), "REPLACE")
    lod = ob.copy()
    lod.data = me.copy()
    ctx.scene.collection.objects.link(lod)
    lod.name = lod.data.name = f"{c.id}_LOD1"
    mod = lod.modifiers.new("d", "DECIMATE")
    mod.ratio = min(1.0, 5500 / triangles(ob))
    with ctx.temp_override(object=lod, active_object=lod):
        ops.object.modifier_apply(modifier="d")
    ob.name = me.name = f"{c.id}_LOD0"
    base = np.zeros(len(me.vertices) * 3)
    me.vertices.foreach_get("co", base)
    ob.shape_key_add(name="Basis", from_mix=False)
    for k, d in K.items():
        sk = ob.shape_key_add(name=k, from_mix=False)
        sk.data.foreach_set("co", base + d.ravel())
        sk.value = 0
    arm = armature(c)
    for o in (ob, lod):
        o.parent = arm
        o.modifiers.new("Armature", "ARMATURE").object = arm
    lod.hide_render = True
    return arm, ob, lod


def armature(c):
    ad = bpy.data.armatures.new("Armature")
    arm = bpy.data.objects.new("Armature", ad)
    bpy.context.scene.collection.objects.link(arm)
    bpy.ops.object.select_all(action="DESELECT")
    bpy.context.view_layer.objects.active = arm
    arm.select_set(True)
    bpy.ops.object.mode_set(mode="EDIT")
    for n in human.rig():
        b = c.J[n]
        e = ad.edit_bones.new(n)
        e.head, e.tail, e.roll = Vector(b["head"]), Vector(b["tail"]), b["roll"]
        if n == "Root":
            e.head, e.tail, e.roll = (0, 0, 0), (0, 0, 0.1), 0
    for n in human.rig():
        if c.J[n]["parent"]:
            ad.edit_bones[n].parent = ad.edit_bones[c.J[n]["parent"]]
    bpy.ops.object.mode_set(mode="OBJECT")
    return arm


def make(cid):
    kit.reset()
    s = CAST[cid]
    paint_skin(cid, s["tone"], s["lips"], s["hair"] if s["age"] < 60 else "#857a6e", s.get("brow_weight", 1.0), s.get("stubble", 0), s["hair"], s["age"], s.get("blush", 0.3), s.get("freckles", 0), s.get("makeup", 0), (s["hair"], 0.96 if s["style"] != "balding" else 0.8, s["style"] == "balding"), seed=int(cid[1:]) * 20)
    paint_eye(cid, s["iris"])
    c = Character(cid, s)
    dress_up(c)
    c.add_body()
    build_hair(c)
    accessories(c)
    return c, *assemble(c)


def portrait(cid, out, res=(360, 720), face=True, samples=12):
    from products import light_scene

    c, arm, ob, lod = make(cid)
    print(cid, "tris", triangles(ob), "lod1", triangles(lod), "height", round(float(c.V[c.body, 2].max()), 3))
    sc = bpy.context.scene
    h = float(c.V[c.body, 2].max())
    light_scene((0, 0, h * 0.5), 4.6, az=-16, el=5, lens=66, samples=samples)
    sc.cycles.use_denoising = True
    sc.render.resolution_x, sc.render.resolution_y = res
    sc.render.filepath = str(out / f"{cid}_full.png")
    bpy.ops.render.render(write_still=True)
    if face:
        cam = sc.camera
        e = c.J_eye("l")
        t = Vector((0, float(e[1]) + 0.05, float(e[2]) - 0.05))
        cam.location = t + Vector((-0.42, -1.5, 0.08))
        cam.rotation_euler = (t - cam.location).to_track_quat("-Z", "Y").to_euler()
        cam.data.lens = 112
        sc.render.resolution_x, sc.render.resolution_y = 480, 560
        sc.render.filepath = str(out / f"{cid}_face.png")
        bpy.ops.render.render(write_still=True)


def export(cid):
    import anim

    c, arm, ob, lod = make(cid)
    clips, speed = anim.bake(arm, CAST[cid]["sex"] < 0.5)
    sc = bpy.context.scene
    sc.render.fps = anim.FPS
    sc.frame_set(0)
    for pb in arm.pose.bones:
        pb.matrix_basis = Matrix.Identity(4)
    export_fbx([arm, ob, lod], ART / "Models" / "Characters" / f"{cid}.fbx", armature=True, anim=True)
    e = c.J_eye("l")
    return dict(id=cid, height=round(float(c.V[c.body, 2].max()), 3), eye_height=round(float(e[2]), 3), walk_speed=round(speed, 3), tris=triangles(ob), tris_lod1=triangles(lod), expressions=list(EXPRESSIONS), clips=clips)


def poses(cid, out, shots):
    """Stills of chosen clip moments, for checking the animation."""
    import anim
    from products import light_scene

    c, arm, ob, lod = make(cid)
    rig = anim.Rig(arm)
    clips = anim.Clips(rig, CAST[cid]["sex"] < 0.5)
    sc = bpy.context.scene
    light_scene((0, -0.1, 0.92), 4.6, az=-24, el=6, lens=62, samples=8)
    sc.render.resolution_x, sc.render.resolution_y = 300, 480
    for name, t in shots:
        anim.apply(arm, rig, getattr(clips, name)(t))
        sc.render.filepath = str(out / f"pose_{cid}_{name}_{t:.2f}.png")
        bpy.ops.render.render(write_still=True)


def _job(a):
    return globals()[a[0]](*a[1:])


if __name__ == "__main__":
    ids = sys.argv[2:] or list(CAST)
    out = BUILD / "people"
    out.mkdir(parents=True, exist_ok=True)
    if sys.argv[1] == "poses":
        from PIL import Image

        shots = [("idle", 1.0), ("walk", 0.0), ("walk", 0.25), ("walk", 0.5), ("present", 1.25), ("talk", 0.4), ("talk_point", 0.25), ("think", 1.0), ("shake_head", 0.5), ("handshake", 1.0), ("happy", 0.8), ("angry", 0.6), ("arms_crossed", 1.0), ("inspect", 2.0), ("wave", 0.8), ("take", 1.6)]
        ids = sys.argv[2:]
        with ProcessPoolExecutor(4) as ex:
            list(ex.map(_job, [("poses", i, out, shots) for i in ids]))
        W = Image.new("RGB", (8 * 250, 480 * 2 * len(ids)), "#4a524e")
        for j, i in enumerate(ids):
            for n, (a, t) in enumerate(shots):
                im = Image.open(out / f"pose_{i}_{a}_{t:.2f}.png")
                W.paste(im, (n % 8 * 250 - 25, (j * 2 + n // 8) * 480), im)
        W.save(BUILD / "poses.png")
    if sys.argv[1] == "sheet":
        with ProcessPoolExecutor(4) as ex:
            list(ex.map(_job, [("portrait", i, out) for i in ids]))
        from PIL import Image

        W = Image.new("RGB", (5 * 420, 760 * math.ceil(len(ids) / 5)), "#4a524e")
        for i, n in enumerate(ids):
            a, b = Image.open(out / f"{n}_full.png"), Image.open(out / f"{n}_face.png")
            b.thumbnail((250, 292))
            W.paste(a, (i % 5 * 420 - 70, i // 5 * 760 + 20), a)
            W.paste(b, (i % 5 * 420 + 180, i // 5 * 760), b)
        W.save(BUILD / "people.png")
    if sys.argv[1] == "export":
        with ProcessPoolExecutor(4) as ex:
            rows = list(ex.map(_job, [("export", i) for i in ids]))
        for r in rows:
            print(r["id"], r["tris"], r["tris_lod1"], r["height"], r["walk_speed"])
        if len(ids) == len(CAST):
            (ART / "Data" / "characters.json").write_text(json.dumps({"characters": rows}, indent=1) + "\n")
