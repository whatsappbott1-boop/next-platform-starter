"""Paths and small helpers shared by every stage of the asset pipeline."""

import json
from pathlib import Path

import numpy as np
from PIL import Image, ImageFont

ROOT = Path(__file__).resolve().parent
ART = ROOT.parent / "unity/Assets/PawnShopEmpire/Art"
TEX = ART / "Textures"
BUILD = ROOT / "build"  # intermediate files, not committed
FONT_DIR = Path("/usr/share/fonts/opentype/inter")
CONFIG = json.loads((ART.parent / "Resources/Config/economy.json").read_text())


def font(weight: str, size: int) -> ImageFont.FreeTypeFont:
    return ImageFont.truetype(str(FONT_DIR / f"Inter-{weight}.otf"), size)


def rng(seed: int) -> np.random.Generator:
    return np.random.default_rng(seed)


def save_rgb(a: np.ndarray, path: Path, quality: int = 92) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    Image.fromarray((np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8)).save(path, **({"quality": quality, "subsampling": 0} if path.suffix == ".jpg" else {"optimize": True}))


def noise(n: int, beta: float, seed: int, ax: float = 1, ay: float = 1, lo: float = 0, hi: float = 1e9) -> np.ndarray:
    """Seamless fractal noise in 0..1 with a 1/f^beta spectrum. ax/ay below 1 draw it out along that axis, lo/hi keep a frequency band."""
    f = np.fft.fftfreq(n) * n
    r = np.hypot(f[None, :] / ax, f[:, None] / ay)
    amp = np.where((r > lo) & (r < hi), 1 / np.maximum(r, 1) ** beta, 0)
    amp[0, 0] = 0
    v = np.fft.ifft2(np.fft.fft2(rng(seed).standard_normal((n, n))) * amp).real
    return normalize(v)


def normalize(v: np.ndarray) -> np.ndarray:
    lo, hi = np.percentile(v, (0.2, 99.8))
    return np.clip((v - lo) / max(hi - lo, 1e-9), 0, 1)


def cells(n: int, count: int, seed: int) -> tuple[np.ndarray, np.ndarray]:
    """Seamless Worley noise: distance to the nearest point and to the nearest border."""
    pts = rng(seed).random((count, 2)) * n
    y, x = np.mgrid[0:n, 0:n]
    d1 = np.full((n, n), 1e9)
    d2 = d1.copy()
    for px, py in pts:
        dx = np.abs(x - px)
        dy = np.abs(y - py)
        d = np.hypot(np.minimum(dx, n - dx), np.minimum(dy, n - dy))
        d2 = np.where(d < d1, d1, np.minimum(d2, d))
        d1 = np.minimum(d1, d)
    scale = n / np.sqrt(count)
    return d1 / scale, (d2 - d1) / scale


def normal_map(h: np.ndarray, strength: float, wrap: bool = True) -> np.ndarray:
    """OpenGL-style (green up) normal map, as Unity and Blender expect."""
    if wrap:
        gx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) / 2
        gy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) / 2
    else:
        gy, gx = np.gradient(h)
    v = np.dstack([-gx * strength, gy * strength, np.ones_like(h)])
    return v / np.linalg.norm(v, axis=2, keepdims=True) * 0.5 + 0.5


def lerp(a, b, t: np.ndarray) -> np.ndarray:
    return np.asarray(a, float) * (1 - t[..., None]) + np.asarray(b, float) * t[..., None]


def hexc(s: str) -> np.ndarray:
    return np.array([int(s[i : i + 2], 16) / 255 for i in (1, 3, 5)])


def smoothstep(a: float, b: float, v: np.ndarray) -> np.ndarray:
    t = np.clip((v - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)
