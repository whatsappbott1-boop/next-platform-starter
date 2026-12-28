"""Procedural modelling kit on top of bmesh. Units are centimetres; Z is up and the front faces -Y."""

import json
import math
from pathlib import Path

import bpy  # must come first: it makes bmesh and mathutils importable

import bmesh  # noqa: E402
import numpy as np
from mathutils import Euler, Matrix, Vector

from common import BUILD, TEX
from materials import MATERIALS

DECALS = json.loads((BUILD / "decals.json").read_text()) if (BUILD / "decals.json").exists() else {}
CM = 0.01


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def _image(name, srgb):
    img = bpy.data.images.load(str(TEX / "Library" / name), check_existing=True)
    img.colorspace_settings.name = "sRGB" if srgb else "Non-Color"
    return img


def material(name):
    """Principled version of a library material, mirroring how URP Lit reads the same maps."""
    if name in bpy.data.materials:
        return bpy.data.materials[name]
    spec = MATERIALS[name]
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    bsdf = nt.nodes["Principled BSDF"]

    def tex(suffix, srgb, ext):
        n = nt.nodes.new("ShaderNodeTexImage")
        n.image = _image(f"{spec['tex']}_{suffix}.{ext}", srgb)
        return n

    def mix(a, factor):
        n = nt.nodes.new("ShaderNodeMix")
        n.data_type, n.blend_type = "RGBA", "MULTIPLY"
        n.inputs["Factor"].default_value = 1
        nt.links.new(a, n.inputs[6])
        n.inputs[7].default_value = factor
        return n.outputs[2]

    linear = lambda h: [((int(h[i : i + 2], 16) / 255 + 0.055) / 1.055) ** 2.4 if int(h[i : i + 2], 16) > 10 else int(h[i : i + 2], 16) / 255 / 12.92 for i in (1, 3, 5)] + [1]  # noqa: E731
    base = mix(tex("A", True, "jpg").outputs["Color"], linear(spec["color"]))
    nt.links.new(base, bsdf.inputs["Base Color"])
    mask = tex("M", False, "png")
    sep = nt.nodes.new("ShaderNodeSeparateColor")
    nt.links.new(mask.outputs["Color"], sep.inputs["Color"])
    nt.links.new(sep.outputs["Red"], bsdf.inputs["Metallic"])
    rough = nt.nodes.new("ShaderNodeMath")
    rough.operation, rough.use_clamp = "MULTIPLY_ADD", True
    nt.links.new(mask.outputs["Alpha"], rough.inputs[0])
    rough.inputs[1].default_value, rough.inputs[2].default_value = -spec["smooth"], 1
    floor = nt.nodes.new("ShaderNodeMath")  # URP squares perceptual roughness as Blender does; keep mirrors from going singular
    floor.operation = "MAXIMUM"
    nt.links.new(rough.outputs[0], floor.inputs[0])
    floor.inputs[1].default_value = 0.05
    nt.links.new(floor.outputs[0], bsdf.inputs["Roughness"])
    if spec.get("normal", 1):
        nm = nt.nodes.new("ShaderNodeNormalMap")
        nm.inputs["Strength"].default_value = spec.get("normal", 1)
        nt.links.new(tex("N", False, "png").outputs["Color"], nm.inputs["Color"])
        nt.links.new(nm.outputs["Normal"], bsdf.inputs["Normal"])
    if spec.get("emission"):
        src = nt.nodes.new("ShaderNodeTexImage")
        if spec.get("emission_map"):
            src.image = _image(spec["emission_map"] + ".jpg", True)
            nt.links.new(src.outputs["Color"], bsdf.inputs["Emission Color"])
        else:
            nt.nodes.remove(src)
            nt.links.new(base, bsdf.inputs["Emission Color"])
        bsdf.inputs["Emission Strength"].default_value = spec["emission"]
    if spec.get("alpha", 1) < 1:
        bsdf.inputs["Alpha"].default_value = spec["alpha"]
    return m


def rot(deg):
    return Euler([math.radians(a) for a in deg]).to_matrix().to_4x4()


def smooth_curve(pts, per=6, closed=False):
    """Catmull-Rom through the points."""
    p = [np.asarray(q, float) for q in pts]
    n = len(p)
    out = []
    for i in range(n if closed else n - 1):
        g = (lambda k: p[k % n]) if closed else (lambda k: p[max(0, min(n - 1, k))])
        a, b, c, d = g(i - 1), g(i), g(i + 1), g(i + 2)
        for u in np.linspace(0, 1, per, endpoint=False):
            out.append(0.5 * (2 * b + (c - a) * u + (2 * a - 5 * b + 4 * c - d) * u * u + (3 * b - a - 3 * c + d) * u**3))
    if not closed:
        out.append(p[-1])
    return [tuple(q) for q in out]


def circle(r, n=24, cx=0, cy=0, ry=None):
    return [(cx + r * math.cos(2 * math.pi * i / n), cy + (ry or r) * math.sin(2 * math.pi * i / n)) for i in range(n)]


def rounded(w, h, r, n=5):
    pts = []
    for cx, cy, a0 in ((w / 2 - r, h / 2 - r, 0), (-w / 2 + r, h / 2 - r, 90), (-w / 2 + r, -h / 2 + r, 180), (w / 2 - r, -h / 2 + r, 270)):
        for i in range(n + 1):
            a = math.radians(a0 + 90 * i / n)
            pts.append((cx + r * math.cos(a), cy + r * math.sin(a)))
    return pts


class Kit:
    def __init__(self, name):
        self.name, self.parts, self.spots, self.xf = name, [], {}, Matrix.Identity(4)

    # ------------------------------------------------------------ plumbing

    def _emit(self, bm, mat, at, r, uv=None, angle=35, grain=None):
        """Finishes a part: UVs in texture repeats, transform, material, smoothing."""
        layer = bm.loops.layers.uv.verify()
        if uv is None:
            tile = MATERIALS[mat]["tile"]
            bm.normal_update()
            for f in bm.faces:
                n = [abs(c) for c in f.normal]
                ax = n.index(max(n))
                a, b = {0: (1, 2), 1: (0, 2), 2: (0, 1)}[ax]
                if grain is not None and "xyz".index(grain) == b:
                    a, b = b, a
                for l in f.loops:
                    l[layer].uv = (l.vert.co[a] / tile + ax * 0.37, l.vert.co[b] / tile + ax * 0.13)
        bm.transform(self.xf @ Matrix.Translation(Vector(at)) @ rot(r))
        me = bpy.data.meshes.new(self.name)
        bm.to_mesh(me)
        bm.free()
        me.materials.append(material(mat))
        me.polygons.foreach_set("use_smooth", [angle > 0] * len(me.polygons))
        if angle > 0:
            me.set_sharp_from_angle(angle=math.radians(angle))
        ob = bpy.data.objects.new(self.name, me)
        bpy.context.scene.collection.objects.link(ob)
        self.parts.append(ob)
        return ob

    def spot(self, check, at):
        self.spots[check] = [round(c, 3) for c in (self.xf @ Vector(at))]

    def move(self, at=(0, 0, 0), r=(0, 0, 0)):
        """Everything added afterwards is placed relative to this frame."""
        self.xf = Matrix.Translation(Vector(at)) @ rot(r)

    # ------------------------------------------------------------ primitives

    def box(self, size, at=(0, 0, 0), mat="walnut", r=(0, 0, 0), bevel=0.0, seg=2, grain="x", taper=(1, 1), angle=35):
        bm = bmesh.new()
        bmesh.ops.create_cube(bm, size=1)
        for v in bm.verts:
            k = taper if v.co.z > 0 else (1, 1)
            v.co = Vector((v.co.x * size[0] * k[0], v.co.y * size[1] * k[1], v.co.z * size[2]))
        if bevel:
            bmesh.ops.bevel(bm, geom=bm.edges[:], offset=bevel, segments=seg, profile=0.5, affect="EDGES")
        return self._emit(bm, mat, at, r, angle=angle, grain=grain)

    def prism(self, poly, depth, at=(0, 0, 0), mat="walnut", r=(0, 0, 0), bevel=0.0, seg=2, grain="x", holes=(), angle=35):
        """Extrudes a 2D outline (local XY) along local Z, centred."""
        bm = bmesh.new()
        if holes:
            edges = []
            for ring in (poly, *holes):
                vs = [bm.verts.new((x, y, -depth / 2)) for x, y in ring]
                edges += [bm.edges.new((vs[i], vs[(i + 1) % len(vs)])) for i in range(len(vs))]
            faces = [g for g in bmesh.ops.triangle_fill(bm, edges=edges, use_beauty=True, normal=(0, 0, -1))["geom"] if isinstance(g, bmesh.types.BMFace)]
        else:
            faces = [bm.faces.new([bm.verts.new((x, y, -depth / 2)) for x, y in poly])]
        up = bmesh.ops.extrude_face_region(bm, geom=faces)["geom"]
        bmesh.ops.translate(bm, vec=(0, 0, depth), verts=[g for g in up if isinstance(g, bmesh.types.BMVert)])
        # The extrusion returns its faces in a different order on every run; the light layout needs the same one each time.
        bm.verts.index_update()
        bm.faces.index_update()
        place = {i: k for k, (_, i) in enumerate(sorted((sorted(v.index for v in f.verts), f.index) for f in bm.faces))}
        bm.faces.sort(key=lambda f: place[f.index])
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
        if bevel:
            rim = [e for e in bm.edges if len(e.link_faces) == 2 and abs(e.verts[0].co.z - e.verts[1].co.z) < 1e-6 and e.calc_face_angle(0) > 1.0]
            bmesh.ops.bevel(bm, geom=rim, offset=bevel, segments=seg, profile=0.5, affect="EDGES")
        return self._emit(bm, mat, at, r, angle=angle, grain=grain)

    def lathe(self, prof, at=(0, 0, 0), mat="brass", r=(0, 0, 0), seg=40, decal=None, angle=35, squash=(1, 1), wave=None):
        """Revolves (radius, z) points. decal=(name, z0, z1) wraps an atlas tile around that height range."""
        bm = bmesh.new()
        rings = []
        for rad, z in prof:
            if rad < 1e-4:
                rings.append([bm.verts.new((0, 0, z))])
            else:
                ring = []
                for i in range(seg):
                    a = 2 * math.pi * i / seg
                    k = rad * (1 + (wave(a, z) if wave else 0))
                    ring.append(bm.verts.new((k * math.cos(a) * squash[0], k * math.sin(a) * squash[1], z)))
                rings.append(ring)
        layer = bm.loops.layers.uv.verify()
        tile = MATERIALS[mat]["tile"]
        length = [0.0]
        for (r0, z0), (r1, z1) in zip(prof, prof[1:]):
            length.append(length[-1] + math.hypot(r1 - r0, z1 - z0))
        rep = max(1, round(2 * math.pi * max(p[0] for p in prof) / tile))
        rect = DECALS[decal[0]] if decal else None

        def uv(i, j):
            if rect:
                t = min(1, max(0, (prof[j][1] - decal[1]) / (decal[2] - decal[1])))
                return rect[0] + (rect[2] - rect[0]) * (0.002 + 0.996 * i / seg), rect[1] + (rect[3] - rect[1]) * t
            return i / seg * rep, length[j] / tile

        for j in range(len(rings) - 1):
            a, b = rings[j], rings[j + 1]
            for i in range(seg):
                k = (i + 1) % seg
                if len(a) == 1 and len(b) == 1:
                    continue
                if len(a) == 1:
                    vs, uvs = [a[0], b[k], b[i]], [uv(i + 0.5, j), uv(i + 1, j + 1), uv(i, j + 1)]
                elif len(b) == 1:
                    vs, uvs = [a[i], a[k], b[0]], [uv(i, j), uv(i + 1, j), uv(i + 0.5, j + 1)]
                else:
                    vs, uvs = [a[i], a[k], b[k], b[i]], [uv(i, j), uv(i + 1, j), uv(i + 1, j + 1), uv(i, j + 1)]
                f = bm.faces.new(vs)
                for l, c in zip(f.loops, uvs):
                    l[layer].uv = c
        return self._emit(bm, mat, at, r, uv=True, angle=angle)

    def cyl(self, rad, h, at=(0, 0, 0), mat="steel", r=(0, 0, 0), seg=28, bevel=0.0, r2=None, angle=35):
        """Cylinder or cone centred on `at`, axis along local Z."""
        r2 = rad if r2 is None else r2
        b = bevel
        prof = [(0, -h / 2), (rad - b, -h / 2), (rad, -h / 2 + b), (r2, h / 2 - b), (r2 - b, h / 2), (0, h / 2)] if b else [(0, -h / 2), (rad, -h / 2), (r2, h / 2), (0, h / 2)]
        return self.lathe(prof, at, mat, r, seg, angle=angle)

    def sphere(self, rad, at=(0, 0, 0), mat="gold", scale=(1, 1, 1), r=(0, 0, 0), seg=20, rings=12):
        prof = [(rad * math.sin(math.pi * i / rings), -rad * math.cos(math.pi * i / rings) * scale[2]) for i in range(rings + 1)]
        prof[0], prof[-1] = (0, prof[0][1]), (0, prof[-1][1])
        return self.lathe(prof, at, mat, r, seg, squash=scale[:2], angle=60)

    def torus(self, R, rad, at=(0, 0, 0), mat="gold", r=(0, 0, 0), seg=40, rseg=12, flat=1.0, arc=360):
        pts = [(R * math.cos(math.radians(a)), R * math.sin(math.radians(a)), 0) for a in np.linspace(0, arc, seg + (arc < 360), endpoint=arc < 360)]
        return self.tube(pts, rad, mat, rseg, closed=arc >= 360, at=at, r=r, flat=flat)

    def tube(self, pts, rad, mat="steel", seg=10, closed=False, at=(0, 0, 0), r=(0, 0, 0), flat=1.0, cap=True, shape=None, up=None):
        """Sweeps a circle (or a custom 2D shape) along points; rad may vary per point."""
        P = [Vector(p) for p in pts]
        n = len(P)
        rads = [rad] * n if np.isscalar(rad) else list(np.interp(np.linspace(0, 1, n), np.linspace(0, 1, len(rad)), rad))
        T = [((P[(i + 1) % n] - P[i - 1]) if closed or 0 < i < n - 1 else (P[1] - P[0] if i == 0 else P[-1] - P[-2])).normalized() for i in range(n)]
        N = Vector(up) if up else T[0].orthogonal()
        N = (N - T[0] * N.dot(T[0])).normalized()
        frames = []
        for i in range(n):
            if i and not up:
                N = (T[i - 1].rotation_difference(T[i]) @ N).normalized()
            elif up:
                N = (Vector(up) - T[i] * Vector(up).dot(T[i])).normalized()
            frames.append((N.copy(), T[i].cross(N)))
        if closed and not up:  # spread the leftover twist
            back = (T[-1].rotation_difference(T[0]) @ frames[-1][0]).normalized()
            twist = back.angle(frames[0][0], 0) * (1 if back.cross(frames[0][0]).dot(T[0]) > 0 else -1)
            frames = [(Matrix.Rotation(twist * i / n, 3, T[i]) @ a, Matrix.Rotation(twist * i / n, 3, T[i]) @ b) for i, (a, b) in enumerate(frames)]
        shape = shape or [(math.cos(2 * math.pi * k / seg), math.sin(2 * math.pi * k / seg) * flat) for k in range(seg)]
        seg = len(shape)
        bm = bmesh.new()
        layer = bm.loops.layers.uv.verify()
        rings = [[bm.verts.new(P[i] + (a * x + b * y) * rads[i]) for x, y in shape] for i, (a, b) in enumerate(frames)]
        tile = MATERIALS[mat]["tile"]
        L = [0.0]
        for i in range(n):
            L.append(L[-1] + (P[(i + 1) % n] - P[i]).length)
        around = 2 * math.pi * max(rads) / tile
        for i in range(n if closed else n - 1):
            a, b = rings[i], rings[(i + 1) % n]
            for k in range(seg):
                q = (k + 1) % seg
                f = bm.faces.new([a[k], a[q], b[q], b[k]])
                for l, c in zip(f.loops, ((L[i] / tile, k / seg * around), (L[i] / tile, (k + 1) / seg * around), (L[i + 1] / tile, (k + 1) / seg * around), (L[i + 1] / tile, k / seg * around))):
                    l[layer].uv = c
        if cap and not closed:
            bm.faces.new(rings[0][::-1])
            bm.faces.new(rings[-1])
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
        return self._emit(bm, mat, at, r, uv=True, angle=40)

    def loft(self, sections, mat, at=(0, 0, 0), r=(0, 0, 0), angle=40, grain=None, cap=True):
        """Skins equal-length 3D outlines."""
        bm = bmesh.new()
        rings = [[bm.verts.new(p) for p in s] for s in sections]
        m = len(rings[0])
        for a, b in zip(rings, rings[1:]):
            for k in range(m):
                bm.faces.new([a[k], a[(k + 1) % m], b[(k + 1) % m], b[k]])
        if cap:
            bm.faces.new(rings[0][::-1])
            bm.faces.new(rings[-1])
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
        return self._emit(bm, mat, at, r, angle=angle, grain=grain)

    def decal(self, name, w, h, at=(0, 0, 0), r=(0, 0, 0), round_=0.0, disc=False, curve=0.0):
        """A flat picture from the atlas facing local +Z; optionally a disc, rounded, or bulged by `curve`."""
        rect = DECALS[name]
        poly = circle(w / 2, 40, ry=h / 2) if disc else rounded(w, h, round_, 4) if round_ else [(-w / 2, -h / 2), (w / 2, -h / 2), (w / 2, h / 2), (-w / 2, h / 2)]
        bm = bmesh.new()
        layer = bm.loops.layers.uv.verify()
        centre = bm.verts.new((0, 0, curve))
        vs = [bm.verts.new((x, y, 0)) for x, y in poly]
        for i in range(len(vs)):
            bm.faces.new([centre, vs[i], vs[(i + 1) % len(vs)]])
        for f in bm.faces:
            for l in f.loops:
                l[layer].uv = (rect[0] + (rect[2] - rect[0]) * (l.vert.co.x / w + 0.5), rect[1] + (rect[3] - rect[1]) * (l.vert.co.y / h + 0.5))
        return self._emit(bm, "decals", at, r, uv=True, angle=60)

    # ------------------------------------------------------------ finishing

    def join(self, ground=True, pivot=None):
        """One mesh in metres: sitting on z=0 and centred, or in world space around a pivot (cm)."""
        with bpy.context.temp_override(active_object=self.parts[0], selected_editable_objects=self.parts):
            bpy.ops.object.join()
        ob = self.parts[0]
        ob.name = ob.data.name = self.name
        me = ob.data
        # Joining keeps one slot per part; merge equal materials to save draw calls.
        slots = [m.name for m in me.materials]
        names = list(dict.fromkeys(slots))
        idx = np.zeros(len(me.polygons), int)
        me.polygons.foreach_get("material_index", idx)
        idx = np.array([names.index(s) for s in slots])[idx]
        me.materials.clear()
        for n in names:
            me.materials.append(bpy.data.materials[n])
        me.polygons.foreach_set("material_index", idx)
        co = np.zeros(len(me.vertices) * 3)
        me.vertices.foreach_get("co", co)
        co = co.reshape(-1, 3)
        lo, hi = co.min(0), co.max(0)
        shift = np.array([-(lo[0] + hi[0]) / 2, -(lo[1] + hi[1]) / 2, -lo[2]]) if ground else -np.array(pivot or (0, 0, 0), float)
        me.vertices.foreach_set("co", ((co + shift) * CM).ravel())
        self.spots = {k: [round((v[i] + shift[i]) * CM, 5) for i in range(3)] for k, v in self.spots.items()}
        me.update()
        self.size = (hi - lo) * CM
        if not ground and pivot:
            ob.location = Vector(pivot) * CM
        return ob


def triangles(ob):
    return sum(len(p.vertices) - 2 for p in ob.data.polygons)


def export_fbx(objects, path: Path, armature=False, anim=False):
    path.parent.mkdir(parents=True, exist_ok=True)
    bpy.ops.object.select_all(action="DESELECT")
    for o in objects:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objects[0]
    bpy.ops.export_scene.fbx(filepath=str(path), use_selection=True, axis_forward="-Z", axis_up="Y", bake_space_transform=not armature, apply_scale_options="FBX_SCALE_ALL", mesh_smooth_type="OFF", use_tspace=False, add_leaf_bones=False,
                             object_types={"MESH", "ARMATURE", "EMPTY"}, bake_anim=anim, bake_anim_use_all_actions=anim, bake_anim_use_nla_strips=False, bake_anim_force_startend_keying=True, bake_anim_simplify_factor=0.3, path_mode="STRIP")


def to_unity(p):
    """Blender (right-handed, Z up, metres) to Unity (left-handed, Y up) as the FBX round trip maps it."""
    return [round(-p[0], 5), round(p[2], 5), round(-p[1], 5)]
