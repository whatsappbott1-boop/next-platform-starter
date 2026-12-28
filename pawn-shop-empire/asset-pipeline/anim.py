"""Procedural body animation: every clip is a function of time that returns a pose, solved with two-bone IK on the
character's own proportions, so hands meet the counter whoever is standing there. Model space, metres, facing -Y."""

import math

import bpy
import numpy as np
from mathutils import Matrix, Quaternion, Vector

FPS = 30
FWD, UP3 = Vector((0, -1, 0)), Vector((0, 0, 1))


def frame(d, a):
    d = d.normalized()
    a = (a - d * a.dot(d)).normalized()
    return Matrix((d, a, d.cross(a))).transposed()


def euler(pitch=0, yaw=0, roll=0):
    """Degrees. pitch: lean forward, yaw: turn to the character's left, roll: tilt to the character's left."""
    return Matrix.Rotation(math.radians(yaw), 3, "Z") @ Matrix.Rotation(math.radians(pitch), 3, "X") @ Matrix.Rotation(math.radians(roll), 3, "Y")


class Rig:
    def __init__(self, arm):
        self.arm = arm
        self.b = {b.name: b for b in arm.data.bones}
        self.head = {n: Vector(b.head_local) for n, b in self.b.items()}
        self.rest = {n: b.matrix_local.to_3x3() for n, b in self.b.items()}
        self.order = []
        for b in arm.data.bones:
            self.order.append(b.name) if b.parent is None else None
        i = 0
        while i < len(self.order):
            self.order += [c.name for c in self.b[self.order[i]].children]
            i += 1
        h = self.head
        self.hand0 = {}
        for s, sx in (("l", 1), ("r", -1)):
            f = (h[f"middle_01_{s}"] - h[f"hand_{s}"]).normalized()
            n = f.cross(h[f"index_01_{s}"] - h[f"pinky_01_{s}"]).normalized()
            if n.dot(Vector((-sx * 0.6, 0, -1))) < 0:
                n = -n
            self.hand0[s] = (f, n)
        self.arm_len = (h["lowerarm_l"] - h["upperarm_l"]).length + (h["hand_l"] - h["lowerarm_l"]).length
        self.size = h["head"].z / 1.55

    def solve(self, p):
        """Returns {bone: basis quaternion} and the pelvis offset in its own frame."""
        h, D, pos = self.head, {}, {}
        D["Root"], pos["Root"] = Matrix.Identity(3), h["Root"].copy()
        D["pelvis"] = euler(*p.get("pelvis_rot", (0, 0, 0)))
        pos["pelvis"] = h["pelvis"] + Vector(p.get("pelvis", (0, 0, 0))) * self.size

        def child(n, parent, d=None):
            pos[n] = pos[parent] + D[parent] @ (h[n] - h[parent])
            D[n] = D[parent] @ (d or Matrix.Identity(3))

        spine = p.get("spine", (0, 0, 0))
        child("spine_01", "pelvis", euler(*[c * 0.3 for c in spine]))
        child("spine_02", "spine_01", euler(*[c * 0.35 for c in spine]))
        child("spine_03", "spine_02", euler(*[c * 0.35 for c in spine]))
        hd = p.get("head", (0, 0, 0))
        child("neck_01", "spine_03", euler(*[c * 0.4 for c in hd]))
        child("head", "neck_01", euler(*[c * 0.6 for c in hd]))
        for s, sx in (("l", 1), ("r", -1)):
            lift = p.get(f"shrug_{s}", 0)
            child(f"clavicle_{s}", "spine_03", Matrix.Rotation(math.radians(-sx * lift), 3, "Y"))
            U, L, H = f"upperarm_{s}", f"lowerarm_{s}", f"hand_{s}"
            child(U, f"clavicle_{s}")
            tgt = p.get(f"hand_{s}")
            t = pos[U] + D["spine_03"] @ Vector((sx * 0.055, 0.0, -self.arm_len * 0.965)) if tgt is None else Vector(tgt)
            self.limb(D, pos, U, L, H, t, D["spine_03"] @ Vector(p.get(f"elbow_{s}", (sx * 0.45, 1, -0.15))), FWD)
            f0, n0 = self.hand0[s]
            fore = (pos[H] - pos[L]).normalized()
            f1 = Vector(p[f"point_{s}"]) if p.get(f"point_{s}") else fore + FWD * 0.10
            n1 = Vector(p.get(f"palm_{s}", (-sx, 0.15, 0)))
            D[H] = frame(f1, n1) @ frame(f0, n0).transposed()
            c = p.get(f"curl_{s}", 0.28)
            hinge = f0.cross(n0).normalized()
            for fi, finger in enumerate(("index", "middle", "ring", "pinky")):
                k = (c[fi] if isinstance(c, (tuple, list)) else c * (0.85 + 0.1 * fi))
                for j in (1, 2, 3):
                    n = f"{finger}_0{j}_{s}"
                    child(n, H if j == 1 else f"{finger}_0{j - 1}_{s}", Matrix.Rotation(math.radians(k * (72, 88, 55)[j - 1]), 3, hinge))
            th = p.get(f"thumb_{s}", 0.25 if isinstance(c, (tuple, list)) else c * 0.8)
            axis = (h[f"thumb_02_{s}"] - h[f"thumb_01_{s}"]).cross(n0 + f0 * 0.2).normalized()
            for j in (1, 2, 3):
                n = f"thumb_0{j}_{s}"
                child(n, H if j == 1 else f"thumb_0{j - 1}_{s}", Matrix.Rotation(math.radians(th * (22, 38, 48)[j - 1]), 3, axis))
            T, C, F, B = f"thigh_{s}", f"calf_{s}", f"foot_{s}", f"ball_{s}"
            child(T, "pelvis")
            ft = p.get(f"foot_{s}", (0.0, 0.0, 0.0))
            pitch, toe = p.get(f"foot_pitch_{s}", 0.0), p.get(f"toe_{s}", 0.0)
            ankle = Vector((sx * 0.095 * self.size + ft[0] * self.size, h[F].y + ft[1] * self.size, h[F].z + ft[2] * self.size))
            out = p.get(f"splay_{s}", 7) * sx
            self.limb(D, pos, T, C, F, ankle, Vector((sx * 0.10, -1, 0)), -FWD)
            natural = Matrix.Rotation(math.radians(out), 3, "Z") @ self.align_foot(s)
            D[F] = Matrix.Rotation(math.radians(out), 3, "Z") @ Matrix.Rotation(math.radians(pitch), 3, "X") @ Matrix.Rotation(math.radians(-out), 3, "Z") @ natural
            pos[F] = ankle
            child(B, F, Matrix.Rotation(math.radians(toe), 3, "X"))
        q = {}
        for n in self.order:
            par = self.b[n].parent
            world = D[n] @ self.rest[n]
            if par is None:
                q[n] = Quaternion((1, 0, 0, 0))
                continue
            local = self.rest[par.name].transposed() @ self.rest[n]
            q[n] = ((D[par.name] @ self.rest[par.name] @ local).transposed() @ world).to_quaternion()
        return q, self.rest["pelvis"].transposed() @ (pos["pelvis"] - h["pelvis"])

    def align_foot(self, s):
        """Turns the rest foot straight ahead without changing how it sits on the floor."""
        d = self.head[f"ball_{s}"] - self.head[f"foot_{s}"]
        return Matrix.Rotation(math.atan2(d.x, -d.y) * -1, 3, "Z")

    def limb(self, D, pos, A, B, C, target, pole, flex0):
        h = self.head
        l1, l2 = (h[B] - h[A]).length, (h[C] - h[B]).length
        S = pos[A]
        v = target - S
        dist = min(max(v.length, abs(l1 - l2) + 1e-3), (l1 + l2) * 0.9985)
        v = v.normalized()
        target = S + v * dist
        perp = (pole - v * pole.dot(v)).normalized()
        a = (l1 * l1 - l2 * l2 + dist * dist) / (2 * dist)
        E = S + v * a + perp * math.sqrt(max(l1 * l1 - a * a, 0))
        d1, d2 = (h[B] - h[A]).normalized(), (h[C] - h[B]).normalized()
        axis = v.cross(-perp)
        D[A] = frame(E - S, axis) @ frame(d1, d1.cross(flex0)).transposed()
        D[B] = frame(target - E, axis) @ frame(d2, d2.cross(flex0)).transposed()
        pos[B], pos[C] = E, target


# ------------------------------------------------------------------ timing helpers


def ease(t):
    t = min(1, max(0, t))
    return t * t * (3 - 2 * t)


def keys(t, *ks):
    """Eased interpolation through (time, value) pairs; values may be numbers or tuples."""
    if t <= ks[0][0]:
        return ks[0][1]
    for (t0, a), (t1, b) in zip(ks, ks[1:]):
        if t <= t1:
            k = ease((t - t0) / (t1 - t0))
            return tuple(x + (y - x) * k for x, y in zip(a, b)) if isinstance(a, tuple) else a + (b - a) * k
    return ks[-1][1]


def osc(t, period, phase=0.0):
    return math.sin(2 * math.pi * (t / period + phase))


def add(a, b):
    return tuple(x + y for x, y in zip(a, b))


class Clips:
    """Poses depend on this body's own joints: chest height, reach, hip width."""

    def __init__(self, rig, female=False):
        self.r, self.f = rig, female
        h = rig.head
        self.sh = h["upperarm_l"]
        self.k = rig.size
        self.chest, self.hip, self.chin = h["spine_03"].z, h["pelvis"].z, h["head"].z - 0.005
        self.wide = self.sh.x

    def base(self, t, period=4.0, shift=0.012):
        b = osc(t, period)
        return dict(pelvis=(shift * osc(t, period * 2), 0, -0.012), pelvis_rot=(0, 0, 1.0 * osc(t, period * 2)), spine=(1.6 + 0.9 * b, 0, -1.4 * osc(t, period * 2)), head=(-0.6 - 0.6 * b, 0, 0), shrug_l=0.8 * b + 0.8, shrug_r=0.8 * b + 0.8)

    def idle(self, t):
        p = self.base(t)
        p["head"] = add(p["head"], (0, 3.5 * osc(t, 4.0, 0.2), 1.2 * osc(t, 4.0, 0.1)))
        return p

    def idle_look(self, t):
        p = self.base(t, 5.0)
        y = keys(t, (0, 0.0), (0.7, 26.0), (1.8, 26.0), (2.8, -28.0), (3.9, -28.0), (5.0, 0.0))
        p["head"], p["spine"] = add(p["head"], (2, y, 0)), add(p["spine"], (0, y * 0.35, 0))
        return p

    WALK = 1.0  # seconds for two steps

    def walk(self, t):
        u = t / self.WALK
        stride = 0.33
        p = dict(pelvis=(0.012 * math.sin(2 * math.pi * u), 0, -0.030 + 0.014 * math.cos(4 * math.pi * u)), pelvis_rot=(1.5, -5 * math.cos(2 * math.pi * u), 1.6 * math.sin(2 * math.pi * u)))
        p["spine"] = (2.5, 9 * math.cos(2 * math.pi * u), -1.6 * math.sin(2 * math.pi * u))
        p["head"] = (-1.5, -4 * math.cos(2 * math.pi * u), 0)
        for s, sx, ph in (("l", 1, 0.0), ("r", -1, 0.5)):
            c = (u + ph) % 1.0
            if c < 0.6:  # stance: heel strike, flat, toe off
                k = c / 0.6
                y = -stride + 2 * stride * k
                pitch = keys(k, (0, -20.0), (0.16, 0.0), (0.62, 0.0), (1.0, 34.0))
                z = keys(k, (0, 0.012), (0.16, 0.0), (0.62, 0.0), (1.0, 0.075))
                toe = keys(k, (0, 0.0), (0.62, 0.0), (1.0, -30.0))
            else:
                k = (c - 0.6) / 0.4
                y = stride - 2 * stride * ease(k)
                pitch = keys(k, (0, 34.0), (0.45, 16.0), (1.0, -20.0))
                z = keys(k, (0, 0.075), (0.4, 0.105), (0.8, 0.045), (1.0, 0.012))
                toe = keys(k, (0, -30.0), (0.3, 0.0), (1, 0.0))
            p[f"foot_{s}"], p[f"foot_pitch_{s}"], p[f"toe_{s}"], p[f"splay_{s}"] = (-sx * 0.022, y, z), pitch, toe, 5
            w = math.cos(2 * math.pi * (u + ph))
            sw = 0.17 * w  # opposite arm swings with the leg
            p[f"hand_{s}"] = (sx * (self.wide + 0.075 * self.k), self.sh.y + sw - 0.045, self.sh.z - self.r.arm_len * (0.955 - 0.035 * abs(w)) - 0.02)
            p[f"curl_{s}"] = 0.35
        return p

    @property
    def walk_speed(self):
        return 2 * 0.33 * self.k / (0.6 * self.WALK)

    COUNTER = 1.055  # hand height above the tray

    def present(self, t):
        """Takes the item from the bag side and sets it on the tray."""
        p = self.base(t, 4.0, 0)
        rest = (-self.wide - 0.055, self.sh.y, self.sh.z - self.r.arm_len * 0.965)
        chest = (-0.13, self.sh.y - 0.30, self.chest + 0.02)
        tray = (-0.015, -0.50, self.COUNTER + 0.05)
        p["hand_r"] = keys(t, (0, rest), (0.6, chest), (1.25, tray), (1.75, tray), (2.4, rest))
        p["spine"] = add(p["spine"], keys(t, (0.5, (0, 0, 0)), (1.25, (15, 6, 0)), (1.75, (15, 6, 0)), (2.4, (0, 0, 0))))
        p["head"] = add(p["head"], keys(t, (0.4, (0, 0, 0)), (1.2, (14, 0, 0)), (1.8, (6, 0, 0)), (2.4, (0, 0, 0))))
        p["palm_r"] = keys(t, (0, (1, 0.15, 0)), (0.6, (0.5, 0, -0.8)), (1.25, (0.15, 0, -1)), (1.75, (0.15, 0, -1)), (2.4, (1, 0.15, 0)))
        p["curl_r"] = keys(t, (0, 0.28), (0.5, 0.62), (1.35, 0.62), (1.6, 0.1), (2.4, 0.28))
        p["elbow_r"] = (-0.8, 0.7, -0.4)
        return p

    def take(self, t):
        p = self.base(t, 4.0, 0)
        rest = (-self.wide - 0.055, self.sh.y, self.sh.z - self.r.arm_len * 0.965)
        chest = (-0.12, self.sh.y - 0.27, self.chest - 0.02)
        tray = (-0.015, -0.50, self.COUNTER + 0.05)
        p["hand_r"] = keys(t, (0, rest), (0.65, tray), (1.0, tray), (1.6, chest), (2.0, chest), (2.6, rest))
        p["spine"] = add(p["spine"], keys(t, (0, (0, 0, 0)), (0.65, (15, 6, 0)), (1.0, (15, 6, 0)), (1.6, (2, 0, 0)), (2.6, (0, 0, 0))))
        p["head"] = add(p["head"], keys(t, (0, (0, 0, 0)), (0.6, (14, 0, 0)), (1.6, (16, 0, 0)), (2.0, (16, 0, 0)), (2.6, (0, 0, 0))))
        p["palm_r"] = keys(t, (0, (1, 0.15, 0)), (0.65, (0.15, 0, -1)), (1.0, (0.15, 0, -1)), (1.6, (0.4, 0.3, -0.6)), (2.6, (1, 0.15, 0)))
        p["curl_r"] = keys(t, (0, 0.28), (0.6, 0.1), (0.95, 0.62), (2.0, 0.62), (2.6, 0.28))
        p["elbow_r"] = (-0.8, 0.7, -0.4)
        return p

    def talk(self, t):
        """Open-handed explaining with both hands."""
        p = self.base(t, 3.0)
        for s, sx, ph in (("l", 1, 0.0), ("r", -1, 0.18)):
            g = 0.5 + 0.5 * osc(t, 1.5, ph)
            p[f"hand_{s}"] = (sx * (0.17 + 0.05 * g) * self.k, self.sh.y - (0.27 + 0.05 * g) * self.k, self.chest - (0.09 - 0.075 * g) * self.k)
            p[f"palm_{s}"], p[f"point_{s}"], p[f"curl_{s}"] = (-sx * 0.55, 0.1, 0.8), (-sx * 0.25, -1, 0.25 + 0.2 * g), 0.22
            p[f"elbow_{s}"] = (sx * 0.8, 0.6, -0.8)
        p["head"] = (3 + 3.0 * osc(t, 1.0), 4 * osc(t, 3.0), 2.5 * osc(t, 1.5))
        return p

    def talk_point(self, t):
        """Makes a point with the right hand while the left rests."""
        p = self.base(t, 3.0)
        g = max(0.0, osc(t, 1.0)) ** 2
        p["hand_r"] = (-0.12 * self.k, self.sh.y - (0.31 + 0.03 * g) * self.k, self.chest + (0.06 - 0.09 * g) * self.k)
        p["palm_r"], p["point_r"], p["curl_r"], p["thumb_r"] = (0.9, 0.1, -0.35), (0.25, -1, 0.45 - 0.5 * g), (0.04, 0.75, 0.85, 0.9), 0.7
        p["elbow_r"] = (-0.8, 0.5, -0.9)
        p["head"] = (2 + 6 * g, -4 + 3 * osc(t, 3.0), 0)
        p["spine"] = add(p["spine"], (3 + 2 * g, 5, 0))
        return p

    def think(self, t):
        p = self.base(t, 4.0)
        p["hand_l"] = (-0.075 * self.k, self.sh.y - 0.205 * self.k, self.chest - 0.055 * self.k)
        p["palm_l"], p["point_l"], p["elbow_l"], p["curl_l"] = (0, 1, 0.1), (-1, -0.2, 0.05), (0.8, 0.2, -1), 0.45
        p["hand_r"] = (-0.055 * self.k, self.sh.y - 0.185 * self.k, self.chin - 0.195 * self.k + 0.006 * osc(t, 2.0))
        p["palm_r"], p["point_r"], p["elbow_r"], p["curl_r"], p["thumb_r"] = (0.3, 1, 0.25), (0.25, -0.12, 1), (-0.35, -0.3, -1), (0.35, 0.6, 0.72, 0.8), 0.15
        p["head"] = (7 + 1.5 * osc(t, 4.0), -7 + 4 * osc(t, 4.0, 0.3), -4)
        return p

    def nod(self, t):
        p = self.base(t, 4.0, 0)
        p["head"] = (keys(t, (0, 0.0), (0.25, 15.0), (0.5, -2.0), (0.75, 13.0), (1.0, 0.0), (1.4, 0.0)), 0, 0)
        return p

    def shake_head(self, t):
        p = self.base(t, 4.0, 0)
        p["head"] = (3, keys(t, (0, 0.0), (0.22, 22.0), (0.55, -22.0), (0.88, 18.0), (1.2, -10.0), (1.5, 0.0)), 0)
        k = keys(t, (0, 0.0), (0.4, 1.0), (1.0, 1.0), (1.5, 0.0))
        rest = (-self.wide - 0.055, self.sh.y, self.sh.z - self.r.arm_len * 0.965)
        up = (-0.14 * self.k, self.sh.y - 0.33 * self.k, self.chest + 0.02)
        p["hand_r"] = tuple(a + (b - a) * k for a, b in zip(rest, up))
        p["hand_r"] = add(p["hand_r"], (0.05 * k * osc(t, 0.5), 0, 0))
        p["palm_r"], p["point_r"] = tuple(a + (b - a) * k for a, b in zip((1, 0.15, 0), (0.15, -1, 0.1))), tuple(a + (b - a) * k for a, b in zip((0, -0.2, -1), (0.1, -0.15, 1)))
        p["curl_r"], p["elbow_r"] = 0.28 - 0.2 * k, (-0.8, 0.6, -0.8)
        return p

    def handshake(self, t):
        p = self.base(t, 4.0, 0)
        rest = (-self.wide - 0.055, self.sh.y, self.sh.z - self.r.arm_len * 0.965)
        out = (-0.02, -0.56, 1.20)
        shake = 0.032 * math.sin((t - 0.6) * 2 * math.pi * 2.4) if 0.6 < t < 1.6 else 0
        p["hand_r"] = add(keys(t, (0, rest), (0.6, out), (1.6, out), (2.2, rest)), (0, 0, shake))
        p["palm_r"], p["point_r"] = (1, 0.1, 0.1), keys(t, (0, (0, -0.2, -1.0)), (0.6, (0.12, -1, 0.0)), (1.6, (0.12, -1, 0.0)), (2.2, (0, -0.2, -1.0)))
        p["curl_r"] = keys(t, (0, 0.28), (0.5, 0.1), (0.7, 0.42), (1.5, 0.42), (1.7, 0.15), (2.2, 0.28))
        p["elbow_r"] = (-0.7, 0.8, -0.6)
        p["spine"] = add(p["spine"], keys(t, (0, (0, 0, 0)), (0.6, (9, 9, 0)), (1.6, (9, 9, 0)), (2.2, (0, 0, 0))))
        p["head"] = keys(t, (0, (0, 0, 0)), (0.6, (-4, -6, 0)), (1.0, (4, -6, 0)), (1.6, (-4, -6, 0)), (2.2, (0, 0, 0)))
        return p

    def happy(self, t):
        p = self.base(t, 4.0, 0)
        k = keys(t, (0, 0.0), (0.35, 1.0), (1.35, 1.0), (1.9, 0.0))
        pump = 0.05 * osc(t, 0.42) * k
        for s, sx in (("l", 1), ("r", -1)):
            rest = (sx * (self.wide + 0.055), self.sh.y, self.sh.z - self.r.arm_len * 0.965)
            up = (sx * 0.24 * self.k, self.sh.y - 0.24 * self.k, self.sh.z - 0.02 + pump)
            p[f"hand_{s}"] = tuple(a + (b - a) * k for a, b in zip(rest, up))
            p[f"palm_{s}"], p[f"point_{s}"] = (-sx, 0.15 + 0.4 * k, 0), tuple(a + (b - a) * k for a, b in zip((0, -0.2, -1), (-sx * 0.1, -0.1, 1)))
            p[f"curl_{s}"], p[f"elbow_{s}"] = 0.28 + 0.62 * k, (sx * 0.9, 0.4, -0.9)
        p["pelvis"] = (0, 0, -0.012 - 0.018 * k * (0.5 + 0.5 * osc(t, 0.42)))
        p["head"] = (-7 * k, 0, 4 * k * osc(t, 0.84))
        p["spine"] = add(p["spine"], (-4 * k, 0, 0))
        return p

    def angry(self, t):
        p = self.base(t, 4.0, 0)
        k = keys(t, (0, 0.0), (0.3, 1.0), (1.4, 1.0), (2.0, 0.0))
        chop = max(0, osc(t, 0.55)) * k
        for s, sx in (("l", 1), ("r", -1)):
            rest = (sx * (self.wide + 0.055), self.sh.y, self.sh.z - self.r.arm_len * 0.965)
            up = (sx * (0.30 - 0.02 * chop) * self.k, self.sh.y - 0.27 * self.k, self.chest + (0.09 - 0.10 * chop) * self.k)
            p[f"hand_{s}"] = tuple(a + (b - a) * k for a, b in zip(rest, up))
            p[f"palm_{s}"], p[f"point_{s}"] = (-sx * (1 - 0.6 * k), 0.15, 0.9 * k), tuple(a + (b - a) * k for a, b in zip((0, -0.2, -1), (sx * 0.35, -1, 0.35)))
            p[f"curl_{s}"], p[f"elbow_{s}"], p[f"shrug_{s}"] = 0.28 - 0.1 * k, (sx * 0.9, 0.5, -0.8), 5 * k
        p["spine"], p["head"] = add(p["spine"], (7 * k, 0, 0)), (2 * k + 4 * chop, 0, 5 * k * osc(t, 1.1))
        return p

    def arms_crossed(self, t):
        p = self.base(t, 4.0)
        y, z = self.sh.y - 0.215 * self.k, self.chest - 0.045 * self.k
        p["hand_l"], p["hand_r"] = (-0.125 * self.k, y - 0.015, z + 0.030), (0.120 * self.k, y - 0.055, z - 0.005)
        p["palm_l"], p["point_l"], p["elbow_l"] = (-0.1, 1, 0.2), (-1, 0.35, 0.25), (0.9, 0.2, -1)
        p["palm_r"], p["point_r"], p["elbow_r"] = (0.1, 1, 0.1), (1, 0.45, 0.15), (-0.9, 0.2, -1)
        p["curl_l"] = p["curl_r"] = 0.35
        tap = max(0, osc(t, 0.5)) if (t % 4.0) < 2.0 else 0
        p["foot_pitch_r"], p["foot_r"] = -11 * tap, (0.02, -0.05, 0.004 * tap)
        p["pelvis"], p["pelvis_rot"], p["head"] = (0.022, 0, -0.014), (0, 0, 2.5), (1, keys(t, (0, 0.0), (1.4, 0.0), (2.0, -16.0), (3.2, -16.0), (4.0, 0.0)), 3)
        return p

    def inspect(self, t):
        """Leans in to look at a shelf, hands behind the back."""
        p = self.base(t, 4.0)
        for s, sx in (("l", 1), ("r", -1)):
            p[f"hand_{s}"] = (sx * 0.045 * self.k, self.sh.y + 0.185 * self.k, self.hip + (0.05 if s == "l" else 0.015))
            p[f"palm_{s}"], p[f"point_{s}"], p[f"elbow_{s}"] = (0, 1, 0), (-sx, 0.1, -0.35), (sx, 0.7, 0)
            p[f"curl_{s}"] = 0.4
        a = keys(t, (0, 0.0), (1.2, 1.0), (2.8, 1.0), (4.0, 0.0))
        p["spine"], p["head"] = (6 + 13 * a, 7 * osc(t, 4.0, 0.25), 0), (2 - 3 * a, 14 * osc(t, 4.0, 0.12), 4 * a)
        p["pelvis"] = (0, 0.03 * a, -0.014)
        return p

    def wave(self, t):
        p = self.base(t, 4.0, 0)
        k = keys(t, (0, 0.0), (0.4, 1.0), (1.5, 1.0), (2.0, 0.0))
        rest = (-self.wide - 0.055, self.sh.y, self.sh.z - self.r.arm_len * 0.965)
        w = osc(t, 0.5) * k
        up = (-0.33 * self.k, self.sh.y - 0.19 * self.k, self.sh.z + 0.13 * self.k)
        p["hand_r"] = add(tuple(a + (b - a) * k for a, b in zip(rest, up)), (0.045 * w, 0, 0))
        p["palm_r"] = tuple(a + (b - a) * k for a, b in zip((1, 0.15, 0), (0.1, -1, 0)))
        p["point_r"] = tuple(a + (b - a) * k for a, b in zip((0, -0.2, -1), (0.35 * w, -0.1, 1)))
        p["curl_r"], p["elbow_r"], p["head"] = 0.28 - 0.18 * k, (-0.9, 0.3, -0.9), (0, -4 * k, -4 * k)
        return p


# name: (seconds, loop)
CLIPS = dict(idle=(8.0, True), idle_look=(5.0, True), walk=(Clips.WALK, True), present=(2.4, False), take=(2.6, False), talk=(3.0, True), talk_point=(3.0, True), think=(4.0, True), nod=(1.4, False), shake_head=(1.5, False),
             handshake=(2.2, False), happy=(1.9, False), angry=(2.0, False), arms_crossed=(4.0, True), inspect=(4.0, True), wave=(2.0, False))


def apply(arm, rig, pose, f=None):
    q, loc = rig.solve(pose)
    for n, r in q.items():
        pb = arm.pose.bones[n]
        pb.rotation_mode = "QUATERNION"
        if f is not None and pb.rotation_quaternion.dot(r) < 0:
            r = -r
        pb.rotation_quaternion = r
        if f is not None and n != "Root":
            pb.keyframe_insert("rotation_quaternion", frame=f)
    pb = arm.pose.bones["pelvis"]
    pb.location = loc
    if f is not None:
        pb.keyframe_insert("location", frame=f)


def bake(arm, female=False, step=2):
    """One action per clip. Returns the clip table for the game."""
    rig = Rig(arm)
    c = Clips(rig, female)
    arm.animation_data_create()
    table = []
    for name, (sec, loop) in CLIPS.items():
        act = bpy.data.actions.new(name)
        act.use_fake_user = True
        arm.animation_data.action = act
        n = round(sec * FPS)
        for f in [*range(0, n, step), n]:
            apply(arm, rig, getattr(c, name)(f / FPS), f)
        table.append(dict(name=name, frames=n, loop=loop))
    arm.animation_data.action = None
    return table, c.walk_speed
