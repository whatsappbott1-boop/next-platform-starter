"""Skin, brows, lips, stubble and eyes painted per customer, using landmarks of the neutral base mesh."""

import numpy as np
from PIL import Image

from common import BUILD, hexc, noise, normalize, smoothstep
from human import hair_field, position_map

N = 2048


def _tile(a, n=N):
    return np.tile(a, (n // a.shape[0] + 1, n // a.shape[1] + 1))[:n, :n]


def paint_skin(name, tone, lips="#a85d50", brow="#2a1c14", brow_weight=1.0, stubble=0.0, beard=None, age=30, blush=0.25, freckles=0.0, makeup=0.0, scalp=None, seed=1):
    P = position_map(N)
    x, y, z = np.abs(P[..., 0]), P[..., 1], P[..., 2]
    sx = P[..., 0]
    ok = np.isfinite(x)
    x, y, z, sx = [np.where(ok, a, 9.0) for a in (x, y, z, sx)]
    base = hexc(tone)
    lin = lambda h: hexc(h)  # noqa: E731
    big, mid, fine = _tile(normalize(noise(512, 2.0, seed))), _tile(normalize(noise(512, 1.2, seed + 1))), _tile(normalize(noise(512, 0.3, seed + 2)))
    face = smoothstep(0.60, 0.64, z) * smoothstep(-0.05, -0.09, y)
    C = base[None, None] * (1 + 0.07 * (big - 0.5) + 0.06 * (mid - 0.5) + 0.05 * (fine - 0.5))[..., None]

    def mix(col, w):
        nonlocal C
        w = np.clip(w, 0, 1)[..., None]
        C = C * (1 - w) + col * w

    blob = lambda cx, cz, rx, rz, p=2: np.exp(-(((x - cx) / rx) ** p) - (((z - cz) / rz) ** p)) * face  # noqa: E731
    red = base * np.array([1.06, 0.72, 0.68])
    mix(red, blush * (0.75 * blob(0.045, 0.695, 0.020, 0.018) + 0.6 * blob(0, 0.692, 0.014, 0.012) + 0.4 * blob(0, 0.632, 0.02, 0.012)))
    mix(red, 0.35 * smoothstep(0.076, 0.084, x) * (z > 0.66))  # ears
    mix(base * np.array([0.72, 0.62, 0.66]), (0.16 + 0.004 * max(0, age - 30)) * blob(0.031, 0.7155, 0.016, 0.006))  # under the eyes
    mix(base * 0.8, 0.25 * blob(0.033, 0.742, 0.018, 0.007))
    rough = np.full((N, N), 0.56) - 0.10 * blob(0, 0.70, 0.02, 0.05) - 0.06 * blob(0, 0.79, 0.05, 0.02) + 0.05 * (mid - 0.5)
    bump = 0.35 * fine + 0.3 * mid
    # ageing: soft creases on the forehead, beside the eyes and from nose to mouth
    a = np.clip((age - 32) / 40, 0, 1)
    if a > 0:
        for h in (0.779, 0.789, 0.799):
            d = np.abs(z - h - 0.003 * np.cos(sx * 70) - 0.0015 * (mid - 0.5))
            bump -= a * 1.6 * np.exp(-((d / 0.0011) ** 2)) * smoothstep(0.05, 0.03, x) * face
        fold = np.abs((x - 0.0235) - (0.693 - z) * 0.42)
        bump -= a * 2.2 * np.exp(-((fold / 0.0014) ** 2)) * smoothstep(0.700, 0.692, z) * smoothstep(0.655, 0.663, z) * face
        for k in (-0.3, 0.05, 0.4):
            d = np.abs((z - 0.7265) - k * (x - 0.047))
            bump -= a * 1.3 * np.exp(-((d / 0.0008) ** 2)) * smoothstep(0.050, 0.054, x) * smoothstep(0.068, 0.060, x) * face
        mix(base * np.array([0.74, 0.55, 0.42]), a * 0.22 * smoothstep(0.74, 0.86, _tile(normalize(noise(1024, 0.75, seed + 9)))) * (z > 0.2))
    if freckles:
        mix(base * np.array([0.66, 0.45, 0.33]), freckles * smoothstep(0.80, 0.9, _tile(normalize(noise(1024, 0.7, seed + 5)))) * blob(0.02, 0.705, 0.045, 0.022))
    # lips
    line = 0.6608 + 0.0008 * np.cos(sx * 130)
    half = 0.0262
    t = np.clip(1 - (x / half) ** 2, 0, 1)
    up = line + 0.0076 * t**0.62 - 0.0014 * np.exp(-((x / 0.0042) ** 2))
    lo = line - 0.0084 * t**0.55
    soft = 0.0011
    lip = smoothstep(up + soft, up - soft, z) * smoothstep(lo - soft, lo + soft, z) * (x < half) * face
    mix(lin(lips), lip * (0.72 + 0.25 * makeup))
    mix(lin(lips) * 0.4, 0.7 * np.exp(-(((z - line) / 0.0009) ** 2)) * smoothstep(half + 0.001, half - 0.008, x) * face)
    rough -= lip * (0.16 + 0.1 * makeup)
    bump = np.where(lip > 0.5, 0.35 * _tile(normalize(noise(512, 0.9, seed + 7, 6, 1))), bump)
    # brows: a tapered arch filled with slanted hair strokes
    u = np.clip((x - 0.0125) / 0.0425, 0, 1)
    arch = 0.7452 + 0.0075 * np.sin(np.clip(u * 1.25, 0, 1.25) * np.pi * 0.62) - 0.0055 * np.clip(u - 0.62, 0, 1) ** 1.2 * 2
    width = (0.0038 * (1 - u) ** 0.35 + 0.0007) * (0.7 + 0.42 * brow_weight)
    strokes = 0.5 + 0.5 * np.sin((x * 1.0 - (z - arch) * 1.3) * 5200 + 5 * mid)
    b = np.exp(-(((z - arch) / width) ** 4)) * smoothstep(0.010, 0.0145, x) * smoothstep(0.0565, 0.051, x) * face
    mix(lin(brow), b * (0.62 + 0.38 * strokes) * min(1.0, 0.62 + 0.3 * brow_weight))
    bump += b * strokes * 0.25
    rough += 0.22 * b
    # lash line and a touch of shadow
    ex, ez = (x - 0.0308), z - 0.7284
    lid = 0.0066 * np.sqrt(np.clip(1 - (ex / 0.0165) ** 2, 0, 1))
    mix(np.array([0.07, 0.045, 0.04]), (0.55 + 0.4 * makeup) * np.exp(-(((ez - lid) / (0.0013 + 0.0005 * makeup)) ** 2)) * (np.abs(ex) < 0.0175) * face)
    mix(np.array([0.10, 0.06, 0.05]), 0.35 * np.exp(-(((ez + lid * 0.9) / 0.0011) ** 2)) * (np.abs(ex) < 0.0165) * face)
    if makeup:
        mix(base * np.array([0.70, 0.52, 0.50]), makeup * 0.45 * np.exp(-((ex / 0.019) ** 2) - (((ez - 0.0105) / 0.006) ** 2)) * face)
    # stubble or beard shadow over jaw and upper lip
    jaw = smoothstep(0.690, 0.672, z - 0.55 * np.clip(x - 0.035, 0, 1)) * smoothstep(0.590, 0.612, z) * smoothstep(-0.045, -0.06, y + 0.25 * (x > 0.07) * (x - 0.07))
    side = smoothstep(0.060, 0.070, x) * smoothstep(0.735, 0.72, z) * smoothstep(-0.050, -0.062, y) * (z > 0.66)
    cheek = smoothstep(0.018, 0.030, x) * smoothstep(0.668, 0.682, z) * smoothstep(0.062, 0.050, x)
    zone = np.clip(jaw + side, 0, 1) * (1 - 0.92 * cheek) * (1 - lip) * (1 - 0.8 * np.exp(-((x / 0.006) ** 2) - (((z - 0.6485) / 0.002) ** 2)))
    zone *= smoothstep(0.6905, 0.682, z) + (x > 0.058) * (z >= 0.682)
    if stubble:
        dots = _tile(normalize(noise(1024, 0.15, seed + 11)))
        mix(lin(beard or brow) * 0.9, np.clip(zone, 0, 1) * stubble * (0.35 + 0.9 * smoothstep(0.5, 0.8, dots)))
        bump += zone * stubble * dots
    if scalp:  # scalp = (hair colour, density, balding): soft hairline under the modelled hair
        col, dens, bald = scalp
        f = hair_field(np.stack([sx, y, z], -1), bald)
        dots = _tile(normalize(noise(1024, 0.35, seed + 13)))
        w = smoothstep(-0.004, 0.0055, f + 0.007 * (dots - 0.5)) * (z > 0.6) * (z < 1)
        mix(lin(col) * (0.55 + 0.6 * dots[..., None].mean()), w * dens * (0.82 + 0.3 * dots))
        bump += w * dens * dots * 2.4
        rough += 0.12 * w
    C = np.where(ok[..., None], np.clip(C, 0, 1), base)
    out = BUILD / "skin"
    out.mkdir(parents=True, exist_ok=True)
    Image.fromarray((C * 255).astype(np.uint8)).save(out / f"{name}_A.png")
    Image.fromarray((np.clip(rough, 0, 1) * 255).astype(np.uint8)).save(out / f"{name}_R.png")
    Image.fromarray((normalize(np.clip(bump, -3, 3)) * 255).astype(np.uint8)).save(out / f"{name}_B.png")
    return out


def paint_eye(name, iris="#5a3a1e", seed=3):
    n = 512
    v, u = np.mgrid[0:n, 0:n] / n * 2 - 1
    r, a = np.hypot(u, v), np.arctan2(v, u)
    white = np.array([0.90, 0.875, 0.85])
    C = np.broadcast_to(white, (n, n, 3)).copy()
    C -= (smoothstep(0.55, 1.05, r) * (0.06 + 0.12 * normalize(noise(n, 1.4, seed))))[..., None] * np.array([0.3, 1.0, 1.0])
    col = hexc(iris)
    fib = 0.75 + 0.3 * np.sin(a * 46 + 3 * np.sin(a * 7)) * 0.5 + 0.25 * np.sin(a * 23 + 2)
    R = 0.47
    irisc = col[None, None] * (fib * (0.75 + 0.9 * smoothstep(0.16, 0.42, r)))[..., None]
    irisc *= (1 - 0.75 * smoothstep(R - 0.10, R, r))[..., None]
    w = smoothstep(R + 0.02, R - 0.02, r)[..., None]
    C = C * (1 - w) + np.clip(irisc, 0, 1) * w
    p = smoothstep(0.19, 0.165, r)[..., None]
    C = C * (1 - p) + 0.012 * p
    C *= (1 - 0.30 * smoothstep(0.1, 0.65, -v))[..., None]  # shade of the upper lid
    out = BUILD / "skin"
    out.mkdir(parents=True, exist_ok=True)
    Image.fromarray((np.clip(C, 0, 1) * 255).astype(np.uint8)).save(out / f"{name}_eye.png")


if __name__ == "__main__":
    import time

    t = time.time()
    paint_skin("test", "#c99474", stubble=0.5, age=55)
    paint_eye("test")
    print(time.time() - t)
