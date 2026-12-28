"""Parametric human shapes from the CC0 MakeHuman/MPFB base mesh (see ASSET_INVENTORY.md for the licence).
Set MPFB_DATA to the `src/mpfb/data` folder of github.com/makehumancommunity/mpfb2.
Everything returned is in metres, Z up, facing -Y, with the character's left at +X."""

import gzip
import itertools
import json
import os
from functools import lru_cache
from pathlib import Path

import numpy as np

from common import BUILD

DATA = Path(os.environ.get("MPFB_DATA", "/home/user/makehumancommunity/mpfb2/src/mpfb/data"))


@lru_cache
def base():
    v, vt, groups, g = [], [], {}, None
    for line in open(DATA / "3dobjs/base.obj"):
        p = line.split()
        if not p:
            continue
        if p[0] == "v":
            v.append([float(c) for c in p[1:4]])
        elif p[0] == "vt":
            vt.append([float(c) for c in p[1:3]])
        elif p[0] == "g":
            g = p[1]
        elif p[0] == "f":
            q = [[int(c) - 1 for c in t.split("/")[:2]] for t in p[1:]]
            groups.setdefault(g, []).append(q)
    faces = {k: (np.array([[c[0] for c in f] for f in fs]), np.array([[c[1] for c in f] for f in fs])) for k, fs in groups.items()}
    return np.array(v), np.array(vt), faces


@lru_cache(maxsize=None)
def target(name):
    p = DATA / "targets" / f"{name}.target.gz"
    if not p.exists():
        return None
    rows = np.array([[float(c) for c in line.split()] for line in gzip.open(p, "rt") if line.strip() and line[0] != "#"])
    return (rows[:, 0].astype(int), rows[:, 1:4]) if len(rows) else None


def _parts(kind, value):
    spec = json.loads((DATA / "targets/macrodetails/macro.json").read_text())["macrotargets"][kind]["parts"]
    for p in spec:
        if p["lowest"] <= value <= p["highest"]:
            t = min(1, max(0, (value - p["lowest"]) / (p["highest"] - p["lowest"])))
            return [(p["low"], 1 - t), (p["high"], t)]
    return [("", 1.0)]


def years(y):
    return 0.1875 + (y - 10) / 15 * 0.3125 if y < 25 else 0.5 + (y - 25) / 65 * 0.5


def shape(gender, age, race, muscle=0.5, weight=0.5, height=0.5, proportions=0.6, cup=0.5, firmness=0.5, details=None):
    """gender 0 female .. 1 male; race = {african, asian, caucasian}; details = {"nose/nose-hump-incr": 0.4, ...}"""
    V = base()[0].copy()

    def add(name, w):
        t = target(name) if w > 1e-3 else None
        if t is not None:
            V[t[0]] += t[1] * w

    G, A, M, W = _parts("gender", gender), _parts("age", years(age)), _parts("muscle", muscle), _parts("weight", weight)
    for (g, wg), (a, wa) in itertools.product(G, A):
        for r, wr in race.items():
            add(f"macrodetails/{r}-{g}-{a}", wr * wg * wa)
        for (m, wm), (w, ww) in itertools.product(M, W):
            k = wg * wa * wm * ww
            add(f"macrodetails/universal-{g}-{a}-{m}-{w}", k)
            for h, wh in _parts("height", height):
                add(f"macrodetails/height/{g}-{a}-{m}-{w}-{h}", k * wh)
            for p, wp in _parts("proportions", proportions):
                add(f"macrodetails/proportions/{g}-{a}-{m}-{w}-{p}", k * wp)
            if g == "female":
                for (c, wc), (f, wf) in itertools.product(_parts("cupsize", cup), _parts("firmness", firmness)):
                    add(f"breast/{g}-{a}-{m}-{w}-{c}-{f}", k * wc * wf)
    for name, w in (details or {}).items():
        add(name, w)
        folder, f = name.split("/")
        if f.startswith("l-"):
            add(f"{folder}/r-{f[2:]}", w)
    return to_world(V)


def to_world(V):
    return np.stack([V[:, 0], -V[:, 2], V[:, 1]], 1) * 0.1


def expression(units, race):
    """Displacement of a face expression built from the unit targets."""
    V = np.zeros((len(base()[0]), 3))
    r = max(race, key=race.get)
    for name, w in units.items():
        t = target(f"expression/units/{r}/{name}")
        assert t is not None, name
        V[t[0]] += t[1] * w
    return to_world(V)


@lru_cache
def rig():
    return json.loads((DATA / "rigs/standard/rig.game_engine.json").read_text())


@lru_cache
def weights():
    """Dense weight matrix (vertices x bones) with at most four influences."""
    w = json.loads((DATA / "rigs/standard/weights.game_engine.json").read_text())["weights"]
    names = list(rig())
    M = np.zeros((len(base()[0]), len(names)))
    for b, rows in w.items():
        for i, x in rows:
            M[i, names.index(b)] = x
    cut = np.sort(M, 1)[:, -4][:, None]
    M[M < cut] = 0
    return names, M / np.maximum(M.sum(1, keepdims=True), 1e-9)


def joint(V, name):
    f = base()[2][name][0]
    return V[np.unique(f)].mean(0)


def bones(V):
    out = {}
    for n, b in rig().items():
        head = joint(V, b["head"]["cube_name"]) if b["head"]["strategy"] == "CUBE" else V[b["head"]["vertex_indices"]].mean(0)
        t = b["tail"]
        tail = joint(V, t["cube_name"]) if t["strategy"] == "CUBE" else V[t["vertex_indices"]].mean(0) if "vertex_indices" in t else head + (0, 0, 0.1)
        out[n] = dict(head=head, tail=tail, roll=b["roll"], parent=b["parent"])
    return out


# ------------------------------------------------------------------ painting in the base mesh's own UV space


def position_map(n=2048):
    """For every texel of the body UV layout: position on the neutral base mesh, so face features sit at known places."""
    cache = BUILD / f"position_map_{n}.npy"
    if cache.exists():
        return np.load(cache)
    V, vt, faces = base()
    f, u = faces["body"]
    P = np.full((n, n, 3), np.nan, np.float32)
    W = to_world(V)
    for a, b, c in ((0, 1, 2), (0, 2, 3)):
        for tri, uv in zip(f[:, [a, b, c]], u[:, [a, b, c]]):
            q = vt[uv] * n
            lo = np.maximum(np.floor(q.min(0)).astype(int) - 1, 0)
            hi = np.minimum(np.ceil(q.max(0)).astype(int) + 2, n)
            x, y = np.meshgrid(np.arange(lo[0], hi[0]) + 0.5, np.arange(lo[1], hi[1]) + 0.5)
            d = (q[1, 1] - q[2, 1]) * (q[0, 0] - q[2, 0]) + (q[2, 0] - q[1, 0]) * (q[0, 1] - q[2, 1])
            if abs(d) < 1e-9:
                continue
            l0 = ((q[1, 1] - q[2, 1]) * (x - q[2, 0]) + (q[2, 0] - q[1, 0]) * (y - q[2, 1])) / d
            l1 = ((q[2, 1] - q[0, 1]) * (x - q[2, 0]) + (q[0, 0] - q[2, 0]) * (y - q[2, 1])) / d
            l2 = 1 - l0 - l1
            m = (l0 > -0.25) & (l1 > -0.25) & (l2 > -0.25)  # slight bleed over the seams
            p = l0[..., None] * W[tri[0]] + l1[..., None] * W[tri[1]] + l2[..., None] * W[tri[2]]
            iy = n - 1 - np.arange(lo[1], hi[1])
            block = P[iy[:, None], np.arange(lo[0], hi[0])[None, :]]
            block[m] = p[m]
            P[iy[:, None], np.arange(lo[0], hi[0])[None, :]] = block
    BUILD.mkdir(exist_ok=True)
    np.save(cache, P)
    return P


def hair_field(P, balding=False):
    """How far (in metres, roughly) a point of the neutral head lies inside the hairline."""
    x, y, z = np.abs(P[..., 0]), P[..., 1], P[..., 2]
    line = 0.800 - 0.9 * np.clip(x - 0.035, 0, 1) - 0.4 * np.clip(x - 0.055, 0, 1)
    side = np.interp(y, [-0.104, -0.088, -0.076, -0.069, -0.060, -0.053, -0.026, -0.014, 0.0, 0.04], [0.790, 0.756, 0.738, 0.703, 0.701, 0.743, 0.743, 0.690, 0.655, 0.642])
    f = z - np.where(y < -0.104, line, np.minimum(line, side))
    if balding:
        f = np.minimum(f, np.minimum(0.793 - z + 0.10 * np.clip(y, 0, 1), y + 0.080))
    return f


if __name__ == "__main__":
    import time

    t = time.time()
    P = position_map()
    print("covered", np.isfinite(P[..., 0]).mean(), time.time() - t)
    W = to_world(base()[0])
    for j in ("joint-l-eye", "joint-mouth", "joint-jaw", "joint-head", "joint-head-2", "joint-neck", "joint-l-hand", "joint-ground"):
        print(j, joint(W, j).round(4))
    V, vt, faces = base()
    head = W[np.unique(faces["body"][0])]
    h = head[head[:, 2] > 0.62]
    print("head bounds", h.min(0).round(3), h.max(0).round(3))
    mid = head[(abs(head[:, 0]) < 0.002) & (head[:, 2] > 0.55) & (head[:, 1] < -0.02)]
    for p in mid[np.argsort(-mid[:, 2])]:
        print(p.round(4), end=" ")
