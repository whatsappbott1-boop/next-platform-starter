"""Seamless PBR texture sets, generated from noise. Output per set:
   *_A.jpg albedo (sRGB) · *_N.png normal · *_M.png R metallic, G occlusion, A smoothness (URP Lit packing)."""

import sys
from concurrent.futures import ProcessPoolExecutor

import numpy as np
from PIL import Image

from common import TEX, cells, hexc, lerp, noise, normal_map, rng, save_rgb, smoothstep


def write(name, albedo, height, strength, metallic, smooth, ao=None):
    n = height.shape[0]
    full = lambda v: np.broadcast_to(np.asarray(v, float), (n, n))  # noqa: E731
    ao = full(1.0 if ao is None else ao)
    save_rgb(albedo, TEX / "Library" / f"{name}_A.jpg")
    save_rgb(normal_map(height, strength), TEX / "Library" / f"{name}_N.png")
    m = np.dstack([full(metallic), ao, np.zeros((n, n)), full(smooth)])
    Image.fromarray((np.clip(m, 0, 1) * 255).astype(np.uint8), "RGBA").save(TEX / "Library" / f"{name}_M.png", optimize=True)


def scratches(n, count, seed, length=(0.05, 0.4)):
    r = rng(seed)
    out = np.zeros((n, n))
    for _ in range(count):
        a, l = r.random() * np.pi, r.uniform(*length) * n
        t = np.linspace(0, l, int(l) + 1)
        bend = r.uniform(-1, 1) * (t / l) ** 2 * l * 0.1
        x = (r.random() * n + np.cos(a) * t - np.sin(a) * bend).astype(int) % n
        y = (r.random() * n + np.sin(a) * t + np.cos(a) * bend).astype(int) % n
        out[y, x] = np.maximum(out[y, x], r.uniform(0.2, 1) * np.sin(np.pi * t / l))
    return out


def metal_polished(n=512):
    wear = noise(n, 1.4, 1)
    s = scratches(n, 90, 2)
    write("metal_polished", np.dstack([0.96 + 0.04 * wear] * 3), -s * 0.6 + noise(n, 0.8, 3) * 0.06, 1.0, 1, 0.86 - 0.12 * smoothstep(0.45, 0.9, wear) - 0.2 * s)


def metal_brushed(n=512):
    streak = noise(n, 0.35, 4, ax=0.02, ay=1.0, hi=240)
    wear = noise(n, 1.5, 5)
    write("metal_brushed", np.dstack([0.9 + 0.1 * streak] * 3), streak, 0.55, 1, 0.56 + 0.12 * streak - 0.12 * wear)


def metal_aged(n=512):
    grime = smoothstep(0.42, 0.85, noise(n, 1.6, 6)) * 0.75 + 0.25 * noise(n, 1.0, 7)
    spots = smoothstep(0.72, 0.95, noise(n, 0.9, 8))
    a = lerp(hexc("#ffffff"), hexc("#7d6a50"), grime * 0.8)
    a *= 1 - 0.45 * spots[..., None]
    write("metal_aged", a, noise(n, 1.0, 9) * 0.4 - spots * 0.5 - scratches(n, 60, 10) * 0.4, 1.4, 1 - 0.35 * grime, 0.7 - 0.38 * grime - 0.2 * spots)


def wood(name, dark, light, n=1024, rings=12, wobble=1.6, pores=0.5, smooth=0.55, flame=0.0, contrast=0.55, seed=20):
    """Plain-sawn board with the grain along x. Every growth ring goes from pale early wood to a dark late-wood line and then starts
    again, and the lines stay long and narrow because the wobble hardly changes along the grain."""
    y, x = np.mgrid[0:n, 0:n] / n
    sway = (noise(n, 2.6, seed, ax=0.22) - 0.5) * wobble + (noise(n, 1.9, seed + 5, ax=0.1) - 0.5) * 0.22 * wobble
    phase = rings * (y + 0.035 * np.sin(2 * np.pi * (y * 2 + 0.3))) + sway * 2.2
    p = phase % 1
    late = smoothstep(0.35, 0.93, p) ** 1.7 * (1 - smoothstep(0.95, 1.0, p))
    late *= 0.55 + 0.45 * noise(n, 1.5, seed + 6, ax=0.05)
    fibre = noise(n, 0.45, seed + 1, ax=0.012, hi=n * 0.3)
    fine = noise(n, 0.25, seed + 7, ax=0.03, lo=n * 0.05)
    tone = noise(n, 2.2, seed + 3, ax=0.18)
    pore = smoothstep(0.80, 0.97, noise(n, 0.15, seed + 2, ax=0.05, lo=n * 0.03)) * (0.35 + 0.65 * late) * pores
    t = np.clip(0.78 - contrast * late - 0.34 * (fibre - 0.5) - 0.16 * (fine - 0.5) + 0.28 * (tone - 0.5) - 0.2, 0, 1)
    a = lerp(hexc(dark), hexc(light), t)
    shine = np.zeros((n, n))
    if flame:  # curly figure: soft bands across the grain that catch the light
        curl = noise(n, 1.9, seed + 4, ax=1.0, ay=0.25)
        shine = 0.5 + 0.5 * np.sin(2 * np.pi * (11 * x + 2.4 * (curl - 0.5)))
        a *= (1 - flame * 0.34 * (1 - shine) ** 1.4 * (0.5 + 0.5 * tone))[..., None]
    a *= (1 - 0.5 * pore)[..., None]
    write(name, a, 0.3 * fibre + 0.12 * fine - pore * 0.8 - 0.12 * late, 0.9 if smooth < 0.7 else 0.35, 0, smooth + 0.1 * (1 - fibre) - 0.06 * late - 0.25 * pore)


def leather(n=512):
    d, edge = cells(n, 900, 30)
    h = smoothstep(0.0, 0.35, edge) * (1 - 0.3 * d)
    crease = smoothstep(0.6, 0.9, noise(n, 1.4, 31))
    v = 0.82 + 0.18 * h - 0.12 * crease
    write("leather", np.dstack([v] * 3), h - 0.4 * crease, 2.2, 0, 0.42 + 0.14 * h - 0.1 * crease, 0.75 + 0.25 * h)


def plastic(n=256):
    write("plastic", np.dstack([0.97 + 0.03 * noise(n, 1.2, 40)] * 3), noise(n, 0.1, 41, lo=20), 0.35, 0, 0.55 + 0.05 * noise(n, 1.0, 42))


def velvet(n=512):
    v = 0.6 * noise(n, 1.5, 50) + 0.4 * noise(n, 0.3, 51, lo=30)
    write("velvet", np.dstack([0.72 + 0.28 * v] * 3), noise(n, 0.2, 52, lo=30), 0.8, 0, 0.12 + 0.06 * v)


def weave(n=512, k=64):
    y, x = np.mgrid[0:n, 0:n] / n * k
    over = ((np.floor(x) + np.floor(y)) % 2).astype(bool)
    h = np.where(over, np.sin(np.pi * (x % 1)) ** 0.5, np.sin(np.pi * (y % 1)) ** 0.5) * np.where(over, np.sin(np.pi * (y % 1)), np.sin(np.pi * (x % 1))) ** 0.35
    fold = noise(n, 1.8, 60)
    write("fabric_weave", np.dstack([0.74 + 0.2 * h + 0.08 * (fold - 0.5)] * 3), h + 0.3 * noise(n, 0.3, 61, lo=40), 1.6, 0, 0.14 + 0.04 * h, 0.7 + 0.3 * h)


def denim(n=512, k=96):
    y, x = np.mgrid[0:n, 0:n] / n * k
    h = 0.5 + 0.5 * np.sin(2 * np.pi * (x + y) / 2)
    v = 0.62 + 0.26 * h + 0.2 * (noise(n, 1.2, 62) - 0.5) + 0.12 * (noise(n, 0.2, 63, ax=0.1) - 0.5)
    write("fabric_twill", np.dstack([v] * 3), h, 1.3, 0, 0.13, 0.75 + 0.25 * h)


def planks(n=1024, rows=6):
    """Oak floor boards along x with staggered joints."""
    y, x = np.mgrid[0:n, 0:n] / n
    row = np.floor(y * rows).astype(int) % rows
    r = rng(70)
    offs, tone = r.random(rows), r.random((rows, 2))
    along = (x + offs[row]) % 1
    board = (along * 2).astype(int) % 2
    v = tone[row, board]
    fibre = noise(n, 0.55, 71, ax=0.035, ay=1.0)
    ring = noise(n, 1.4, 72, ax=0.05, ay=1.0)
    ring = np.take_along_axis(ring, ((np.arange(n)[None, :] + (row * 173 + board * 397)) % n), 1)
    t = np.clip(0.5 * ring + 0.3 * fibre + 0.35 * v - 0.1, 0, 1)
    a = lerp(hexc("#4a2f1c"), hexc("#a8764a"), t)
    gy, gx = np.abs((y * rows) % 1 - 0.5) * 2, np.abs((along * 2) % 1 - 0.5) * 2
    gap = np.maximum(smoothstep(0.965, 0.99, gy), smoothstep(0.996, 0.9995, gx))
    a *= (1 - 0.75 * gap)[..., None]
    wear = noise(n, 1.6, 73)
    write("floor_planks", a, 0.25 * fibre - 2.5 * gap, 1.3, 0, 0.52 + 0.16 * (wear - 0.5) - 0.12 * fibre - 0.35 * gap, 1 - 0.6 * gap)


def plaster(n=512):
    h = 0.6 * noise(n, 1.2, 80) + 0.4 * noise(n, 0.5, 81, lo=12)
    write("plaster", np.dstack([0.93 + 0.07 * h] * 3), h, 1.2, 0, 0.18 + 0.08 * h)


def damask(n=512):
    """Two-tone wallpaper: a mirrored ornament built from polar waves, printed slightly glossier than its ground."""
    y, x = np.mgrid[0:n, 0:n] / n * 2
    u, v = np.abs((x % 1) - 0.5) * 2, (y + (np.floor(x) % 2) * 0.5) % 1
    cx, cy = u, (v - 0.5) * 2
    r, th = np.hypot(cx * 1.15, cy * 0.9), np.arctan2(cy, cx)
    petal = np.cos(4 * th) * 0.16 + np.cos(8 * th) * 0.07 + 0.46
    m = smoothstep(0.03, -0.03, np.abs(r - petal) - 0.055) + smoothstep(0.03, -0.03, r - 0.16) + smoothstep(0.03, -0.03, np.abs(r - 0.84 - 0.05 * np.cos(12 * th)) - 0.03)
    m = np.clip(m, 0, 1)
    g = 0.86 + 0.06 * noise(n, 1.4, 85)
    write("wallpaper", np.dstack([g + 0.14 * m] * 3), m + 0.4 * noise(n, 0.3, 86, lo=30), 0.5, 0, 0.2 + 0.18 * m)


def concrete(n=512):
    b = noise(n, 1.5, 90)
    pit = smoothstep(0.8, 0.95, noise(n, 0.6, 91, lo=6))
    v = 0.62 + 0.24 * b + 0.06 * noise(n, 0.4, 92, lo=20) - 0.2 * pit
    write("concrete", np.dstack([v, v * 0.985, v * 0.96]), b * 0.4 - pit, 1.4, 0, 0.24 + 0.12 * b, 1 - 0.4 * pit)


def brick(n=1024, rows=12, cols=4):
    y, x = np.mgrid[0:n, 0:n] / n
    row = np.floor(y * rows).astype(int)
    xs = x * cols + (row % 2) * 0.5
    col = np.floor(xs).astype(int) % cols
    tone = rng(100).random((rows, cols))[row % rows, col]
    rough = noise(n, 0.9, 101)
    dx, dy = (0.5 - np.abs(xs % 1 - 0.5)) / cols, (0.5 - np.abs((y * rows) % 1 - 0.5)) / rows
    mortar = 1 - smoothstep(0.004, 0.0075, np.minimum(dx, dy) + (rough - 0.5) * 0.004)
    a = lerp(hexc("#5c2a1e"), hexc("#9a5038"), np.clip(tone * 0.7 + rough * 0.4 - 0.05, 0, 1))
    a = a * (1 - mortar[..., None]) + hexc("#a59c8c") * (0.7 + 0.3 * rough[..., None]) * mortar[..., None]
    write("brick", a, (1 - mortar) * 2.2 + 0.5 * rough, 1.6, 0, 0.16 + 0.1 * rough, 1 - 0.45 * mortar)


def asphalt(n=512):
    d, _ = cells(n, 1600, 110)
    v = 0.2 + 0.1 * noise(n, 1.5, 111) + 0.14 * smoothstep(0.5, 0.1, d) * noise(n, 0.1, 112, lo=20)
    write("asphalt", np.dstack([v, v, v * 1.03]), 1 - d, 1.4, 0, 0.22)


def cardboard(n=512):
    y, _ = np.mgrid[0:n, 0:n] / n
    flute = 0.5 + 0.5 * np.sin(2 * np.pi * y * 48)
    v = 0.8 + 0.1 * noise(n, 1.4, 120) + 0.05 * noise(n, 0.4, 121, ax=0.1) + 0.03 * flute
    write("cardboard", v[..., None] * hexc("#c69a68") * 1.05, flute * 0.35 + 0.3 * noise(n, 0.5, 122), 0.7, 0, 0.18)


def rug(n=1024):
    """Persian-style rug, not tiling: nested borders and a mirrored field."""
    y, x = np.mgrid[0:n, 0:n] / n
    u, v = np.abs(x - 0.5) * 2, np.abs(y - 0.5) * 2
    e = np.maximum(u, v)
    navy, wine, cream, gold = map(hexc, ("#1d2740", "#6d1f24", "#d9c8a4", "#b0813d"))
    a = np.broadcast_to(wine, (n, n, 3)).copy()
    q = 20
    fx, fy = u * q, v * q
    flower = np.cos(np.pi * fx) * np.cos(np.pi * fy) + 0.35 * np.cos(3 * np.pi * fx) * np.cos(3 * np.pi * fy)
    a[flower > 0.75] = cream
    a[flower < -0.85] = gold
    d = np.abs(u) * 1.1 + np.abs(v)
    ring = 0.62 + 0.05 * np.cos(10 * np.arctan2(v, u + 1e-6))
    med = d < ring
    a[med] = navy
    a[med & (np.abs(d - ring + 0.04) < 0.012)] = cream
    pet = np.hypot(u, v) < 0.3 + 0.07 * np.cos(8 * np.arctan2(v, u + 1e-6))
    a[pet] = wine
    a[np.hypot(u, v) < 0.13 + 0.03 * np.cos(8 * np.arctan2(v, u + 1e-6))] = gold
    a[med & ~pet & (flower > 0.8)] = gold
    for lo, hi, c in ((0.78, 0.8, cream), (0.8, 0.93, navy), (0.93, 0.945, gold), (0.945, 1.0, wine)):
        a[(e >= lo) & (e < hi)] = c
    border = (e >= 0.81) & (e < 0.92)
    k = np.where(u > v, v, u) * 26
    a[border & (np.abs((k % 1) - 0.5) + np.abs(e - 0.865) * 9 < 0.42)] = gold
    a[border & (np.abs((k % 1) - 0.5) + np.abs(e - 0.865) * 9 < 0.2)] = wine
    pile = noise(n, 0.3, 131, lo=60)
    a = a * (0.7 + 0.3 * pile + 0.18 * (noise(n, 1.6, 132) - 0.5))[..., None]
    write("rug", a, pile, 1.8, 0, 0.1)


def skin(n=512):
    d, edge = cells(n, 2600, 140)
    write("skin", np.dstack([0.94 + 0.05 * noise(n, 1.3, 141), 0.92 + 0.07 * noise(n, 1.2, 142), 0.91 + 0.08 * noise(n, 1.2, 142)]), smoothstep(0, 0.4, edge), 0.7, 0, 0.36 + 0.1 * noise(n, 1.2, 143))


def hair(n=512):
    s = noise(n, 0.25, 150, ax=1.0, ay=0.02)
    write("hair", np.dstack([0.45 + 0.55 * s] * 3), s, 1.6, 0, 0.42 + 0.12 * s)


def sky(w=1024):
    """Dusk over the street: a panorama whose warm side lies behind the shop. Colour only, no other maps."""
    v, u = np.mgrid[0 : w // 2, 0:w]
    up = 1 - (v + 0.5) / (w // 4)  # 1 overhead, 0 horizon, below that the street hides it
    lon = ((u + 0.5) / w - 0.5) * 2 * np.pi
    h = np.clip(up, 0, 1)
    west = 0.5 + 0.5 * np.cos(lon - np.pi / 2)  # three quarters across is -Z in Unity's panorama sky
    col = lerp(hexc("#32456f"), hexc("#141d3a"), smoothstep(0.1, 0.9, h))
    col = lerp(col, lerp(hexc("#56608a"), hexc("#d98a5e"), west), (1 - h) ** 5)
    cloud = noise(w, 1.7, 160, ax=0.3, ay=1.0)[: w // 2]
    seam = np.minimum(1, np.minimum(u, w - 1 - u) / 60)
    band = smoothstep(0.38, 0.62, cloud) * smoothstep(0.02, 0.2, up) * (1 - smoothstep(0.45, 0.8, up)) * seam
    col = lerp(col, lerp(hexc("#6a6480"), hexc("#e8a57c"), west), band * 0.55)
    save_rgb(np.where(up[..., None] > 0, col, hexc("#2a2d3a")), TEX / "Library" / "sky_A.jpg")


JOBS = [
    (sky, {}),
    (metal_polished, {}), (metal_brushed, {}), (metal_aged, {}), (leather, {}), (plastic, {}), (velvet, {}), (weave, {}), (denim, {}), (planks, {}), (plaster, {}),
    (damask, {}), (concrete, {}), (brick, {}), (asphalt, {}), (cardboard, {}), (rug, {}), (skin, {}), (hair, {}),
    (wood, dict(name="wood_walnut", dark="#2c180e", light="#8a5836", rings=13, wobble=1.0, contrast=0.47, seed=20)),
    (wood, dict(name="wood_mahogany", dark="#3f130a", light="#9a4425", rings=10, smooth=0.76, contrast=0.42, seed=24)),
    (wood, dict(name="wood_spruce", n=512, dark="#b0722f", light="#ecc384", rings=24, wobble=0.3, pores=0.08, smooth=0.74, contrast=0.45, seed=28)),
    (wood, dict(name="wood_maple", n=512, dark="#843a12", light="#e08a38", rings=9, wobble=0.9, pores=0.08, smooth=0.8, flame=0.5, contrast=0.22, seed=32)),
    (wood, dict(name="wood_ebony", n=512, dark="#100c0a", light="#3a2c24", rings=12, wobble=0.8, pores=0.3, smooth=0.62, seed=36)),
]


def _run(job):
    fn, kw = job
    fn(**kw)


if __name__ == "__main__":
    wanted = [(f, kw) for f, kw in JOBS if len(sys.argv) < 2 or kw.get("name", f.__name__) in sys.argv[1:]]
    with ProcessPoolExecutor(4) as ex:
        list(ex.map(_run, wanted))
    print(len(wanted), "texture sets")
