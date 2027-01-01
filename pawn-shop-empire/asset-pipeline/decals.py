"""One 2048 atlas for everything that needs a picture: screens, dials, coins, cards, signs, posters.
A single material covers all of them. Rects are written to build/decals.json as [u0, v0, u1, v1]."""

import json
import math

import numpy as np
from PIL import Image, ImageChops, ImageDraw, ImageFilter

from common import BUILD, TEX, font, noise, normal_map, rng, save_rgb

SIZE = 2048
SS = 2  # tiles are drawn twice as large, then reduced


class Tile:
    def __init__(self, w, h, bg="#000000", metallic=0.0, smooth=0.5):
        self.w, self.h = w, h
        self.img = Image.new("RGB", (w * SS, h * SS), bg)
        self.height = Image.new("L", (w * SS, h * SS), 128)
        self.metal = Image.new("L", (w * SS, h * SS), int(metallic * 255))
        self.smooth = Image.new("L", (w * SS, h * SS), int(smooth * 255))
        self.d, self.hd = ImageDraw.Draw(self.img), ImageDraw.Draw(self.height)
        self.emissive = False
        self.strength = 3.0

    def s(self, *v):
        return [x * SS for x in v]

    def text(self, x, y, t, size, fill, weight="Bold", anchor="mm", height=None):
        f = font(weight, int(size * SS))
        self.d.text((x * SS, y * SS), t, font=f, fill=fill, anchor=anchor)
        if height is not None:
            self.hd.text((x * SS, y * SS), t, font=f, fill=height, anchor=anchor)

    def gradient(self, top, bottom, box=None):
        x0, y0, x1, y1 = self.s(*(box or (0, 0, self.w, self.h)))
        t = np.linspace(0, 1, y1 - y0)[:, None, None]
        a = np.array(ImageColor(top)) * (1 - t) + np.array(ImageColor(bottom)) * t
        self.img.paste(Image.fromarray(np.broadcast_to(a, (y1 - y0, x1 - x0, 3)).astype(np.uint8)), (x0, y0))

    def grain(self, amount, beta=1.2, seed=0):
        n = max(self.img.size)
        g = Image.fromarray((255 * (1 - amount + amount * noise(n, beta, seed + 200))).astype(np.uint8)).crop((0, 0, *self.img.size))
        self.img = ImageChops.multiply(self.img, Image.merge("RGB", [g] * 3))
        self.d = ImageDraw.Draw(self.img)


def ImageColor(c):
    from PIL import ImageColor as IC

    return IC.getrgb(c)


def ring(d, cx, cy, r, w, fill):
    d.ellipse([cx - r, cy - r, cx + r, cy + r], outline=fill, width=max(1, int(w)))


def disc(d, cx, cy, r, fill):
    d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=fill)


def polar(cx, cy, r, deg):
    a = math.radians(deg - 90)
    return cx + r * math.cos(a), cy + r * math.sin(a)


def phone(style):
    t = Tile(192, 400, "#05070c", smooth=0.95)
    top, bottom = (("#1b3a6b", "#c86a4a"), ("#2a1450", "#1fa3a3"))[style]
    t.gradient(top, bottom)
    for i in range(6):
        y = (0.45 + 0.09 * i) * t.h
        pts = [(x * SS, (y + 16 * math.sin(x / 31 + i * 1.7) + 8 * math.sin(x / 13 + i)) * SS) for x in range(0, t.w + 1, 4)]
        shade = tuple(int(c * (0.75 - 0.1 * i)) for c in ImageColor(bottom))
        t.d.polygon(pts + [(t.w * SS, t.h * SS), (0, t.h * SS)], fill=shade)
    t.text(96, 78, "10:24", 40, "#ffffff", "Light")
    t.text(96, 108, "Tuesday 14 May", 10, "#e8eefc", "Medium")
    r = rng(style)
    for i in range(4):
        x = 34 + i * 42
        t.d.rounded_rectangle(t.s(x - 14, 352, x + 14, 380), 8 * SS, fill=tuple(int(v) for v in r.integers(90, 250, 3)))
    t.emissive = True
    return t


def tablet():
    t = Tile(400, 288, smooth=0.95)
    t.gradient("#0f2b33", "#d99a4e")
    r = rng(5)
    for row in range(3):
        for c in range(6):
            x, y = 52 + c * 60, 70 + row * 62
            t.d.rounded_rectangle(t.s(x - 18, y - 18, x + 18, y + 18), 9 * SS, fill=tuple(int(v) for v in r.integers(70, 245, 3)))
    t.text(200, 20, "10:24", 13, "#ffffff", "SemiBold")
    t.emissive = True
    return t


def laptop(game):
    t = Tile(448, 280, smooth=0.9)
    if game:
        t.gradient("#12061f", "#5a1240")
        for i in range(14):
            t.d.line(t.s(224 + (i - 6.5) * 14, 168, 224 + (i - 6.5) * 120, 280), fill="#e0398a", width=SS)
        for i in range(7):
            y = 168 + 112 * (i / 7) ** 1.8
            t.d.line(t.s(0, y, 448, y), fill="#e0398a", width=SS)
        disc(t.d, *t.s(224, 130, 52), "#ffb347")
        for y in range(118, 184, 9):
            t.d.rectangle(t.s(160, y, 290, y + 3), fill="#33102f")
        t.d.polygon([v * SS for v in (0, 170, 60, 110, 110, 150, 150, 120, 190, 170)], fill="#1a0826")
        t.d.polygon([v * SS for v in (448, 170, 400, 100, 340, 152, 300, 130, 262, 170)], fill="#1a0826")
    else:
        t.gradient("#1d3557", "#74a3c7")
        t.d.rounded_rectangle(t.s(70, 34, 380, 236), 6 * SS, fill="#f5f6f8")
        t.d.rectangle(t.s(70, 48, 380, 62), fill="#dde2e9")
        for i, h in enumerate((40, 66, 52, 88, 74, 104)):
            t.d.rectangle(t.s(96 + i * 24, 210 - h, 112 + i * 24, 210), fill="#2f6f9f")
        for i in range(9):
            t.d.rectangle(t.s(256, 80 + i * 14, 256 + (106, 88, 96, 60, 100, 84, 92, 70, 50)[i], 85 + i * 14), fill="#b7bfca")
        t.d.rectangle(t.s(0, 262, 448, 280), fill="#14253c")
    t.emissive = True
    return t


def keyboard(backlit):
    t = Tile(448, 176, "#17181b" if backlit else "#24262a", smooth=0.35)
    rows = ["`1234567890-=", "QWERTYUIOP[]", "ASDFGHJKL;'", "ZXCVBNM,./"]
    r = 0
    for j, keys in enumerate(rows):
        x = 10 + (0, 14, 20, 32)[j]
        for k in keys:
            y = 14 + j * 31
            col = "#0c0d0f"
            t.d.rounded_rectangle(t.s(x, y, x + 27, y + 26), 4 * SS, fill=col)
            t.hd.rounded_rectangle(t.s(x, y, x + 27, y + 26), 4 * SS, fill=190)
            hue = "#ff4f7b" if (r + j) % 3 == 0 else "#5fd1ff" if (r + j) % 3 == 1 else "#a07bff"
            t.text(x + 13, y + 13, k, 11, hue if backlit else "#cfd3da", "Medium")
            x += 32
            r += 1
        t.d.rounded_rectangle(t.s(x, 14 + j * 31, 438, 40 + j * 31), 4 * SS, fill="#0c0d0f")
        t.hd.rounded_rectangle(t.s(x, 14 + j * 31, 438, 40 + j * 31), 4 * SS, fill=190)
    for a, b in ((10, 70), (76, 120), (126, 320), (326, 370), (376, 438)):
        t.d.rounded_rectangle(t.s(a, 138, b, 164), 4 * SS, fill="#0c0d0f")
        t.hd.rounded_rectangle(t.s(a, 138, b, 164), 4 * SS, fill=190)
    return t


def console():
    t = Tile(320, 184, smooth=0.95)
    t.gradient("#6fc3e8", "#e6f4d9")
    t.d.rectangle(t.s(0, 138, 320, 184), fill="#4c8a3a")
    t.d.rectangle(t.s(0, 138, 320, 146), fill="#6fb552")
    for x, y in ((52, 108), (76, 108), (100, 108), (196, 84), (220, 84)):
        t.d.rectangle(t.s(x, y, x + 22, y + 22), fill="#b8692f", outline="#6d3a17", width=SS * 2)
    for cx, cy in ((250, 34), (120, 40)):
        for dx in (-16, 0, 16):
            disc(t.d, *t.s(cx + dx, cy, 13), "#ffffff")
    disc(t.d, *t.s(150, 122, 13), "#e0483a")
    disc(t.d, *t.s(154, 118, 3), "#ffffff")
    t.text(40, 14, "SCORE 04200", 10, "#17324a", "Black", "mm")
    t.emissive = True
    return t


ROMAN = ["XII", "I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X", "XI"]


def dial(kind):
    n = 256
    face, ink, accent, smooth = {"field": ("#ece4cf", "#1c1a17", "#a2432b", 0.5), "diver": ("#0b1f3a", "#f2f4ee", "#e8882d", 0.7), "dress": ("#f7f1e2", "#5b4522", "#8a6a2f", 0.6), "clock": ("#f3ecda", "#15120f", "#15120f", 0.45),
                                "pocket": ("#f8f6f0", "#16171a", "#27406b", 0.75)}[kind]
    t = Tile(n, n, face, smooth=smooth)
    c = n / 2
    if kind == "dress":
        for i in range(120):
            a = polar(c * SS, c * SS, 100 * SS, i * 3)
            t.d.line([c * SS, c * SS, *a], fill="#ede4cd", width=SS)
    ring(t.d, *t.s(c, c, c - 8), 2 * SS, ink)
    for i in range(60):
        long = i % 5 == 0
        a, b = polar(c * SS, c * SS, (c - 12) * SS, i * 6), polar(c * SS, c * SS, (c - (24 if long else 17)) * SS, i * 6)
        t.d.line([*a, *b], fill=ink, width=SS * (3 if long else 1))
        t.hd.line([*a, *b], fill=200, width=SS * (3 if long else 1))
    for h in range(12):
        x, y = polar(c, c, c - 40, h * 30)
        if kind == "field":
            t.text(x, y, str(h or 12), 26, ink, "Bold", height=190)
        elif kind == "diver":
            disc(t.d, *t.s(x, y, 9), "#e9f3d8")
            disc(t.hd, *t.s(x, y, 9), 215)
        else:
            f = font("SemiBold", {"clock": 30, "pocket": 27}.get(kind, 20) * SS)
            im = Image.new("L", (110 * SS, 60 * SS), 0)
            ImageDraw.Draw(im).text((55 * SS, 30 * SS), ROMAN[h], font=f, fill=255, anchor="mm")
            im = im.rotate(-h * 30, expand=True, resample=Image.BICUBIC)
            t.img.paste(ink, (int(x * SS - im.width / 2), int(y * SS - im.height / 2)), im)
    names = {"field": "MERIDIAN", "diver": "ABYSSUM", "dress": "Laurent & Fils", "clock": "HARTWELL · BATH", "pocket": "Ashdown"}
    t.text(c, c - 40, names[kind], 11, ink, "SemiBold")
    if kind == "diver":
        t.text(c, c + 46, "300 m", 11, accent, "Bold")
    if kind == "pocket":  # small seconds above the six
        disc(t.d, *t.s(c, c + 50, 23), "#efece3")
        ring(t.d, *t.s(c, c + 50, 23), SS, ink)
        for i in range(12):
            t.d.line([*polar(c * SS, (c + 50) * SS, 22 * SS, i * 30), *polar(c * SS, (c + 50) * SS, 17 * SS, i * 30)], fill=ink, width=SS)
        t.d.line([c * SS, (c + 50) * SS, *polar(c * SS, (c + 50) * SS, 17 * SS, 250)], fill=accent, width=2 * SS)
    # Ten past ten: the hands are part of the dial, one draw call less.
    for deg, l, w, col in ((305, 0.46, 9, ink), (60, 0.7, 6, ink), (200, 0.76, 2, accent))[:2 if kind == "pocket" else 3]:
        for d_, f in ((t.d, col), (t.hd, 240)):
            tip, tail = polar(c * SS, c * SS, l * c * SS, deg), polar(c * SS, c * SS, -0.12 * c * SS, deg)
            d_.line([*tail, *tip], fill=f, width=w * SS)
    disc(t.d, *t.s(c, c, 7), accent)
    disc(t.hd, *t.s(c, c, 7), 250)
    return t


def profile(d, cx, cy, s, fill, flip=1, ancient=False):
    """A classical head in profile, for coins and medals."""
    pts = [(-.10, .62), (-.30, .52), (-.24, .22), (-.42, -.02), (-.44, -.32), (-.26, -.60), (.04, -.68), (.26, -.56), (.33, -.34), (.31, -.22), (.44, -.02), (.34, .03), (.35, .12), (.30, .17), (.32, .27), (.20, .37), (.08, .36), (.12, .62)]
    # Smooth the outline with a closed Catmull-Rom curve.
    out = []
    n = len(pts)
    for i in range(n):
        p0, p1, p2, p3 = (np.array(pts[(i + k - 1) % n]) for k in range(4))
        for u in np.linspace(0, 1, 6, endpoint=False):
            out.append(0.5 * (2 * p1 + (p2 - p0) * u + (2 * p0 - 5 * p1 + 4 * p2 - p3) * u * u + (3 * p1 - p0 - 3 * p2 + p3) * u**3))
    d.polygon([(cx + flip * x * s, cy + y * s) for x, y in out], fill=fill)
    for k in range(7):  # laurel leaves
        a = math.radians(200 + k * 21)
        lx, ly = cx + flip * (-0.04 + 0.36 * math.cos(a)) * s, cy + (-0.3 + 0.32 * math.sin(a)) * s
        d.ellipse([lx - 0.085 * s, ly - 0.045 * s, lx + 0.085 * s, ly + 0.045 * s], fill=min(255, fill + 45) if isinstance(fill, int) else fill)


def coin(kind):
    n = 224
    base = {"silver": "#dcdcd8", "gold": "#f0c25a", "ancient": "#b9a97f", "medal": "#d8a94a"}[kind]
    t = Tile(n, n, base, metallic=1, smooth={"silver": 0.7, "gold": 0.78, "ancient": 0.42, "medal": 0.72}[kind])
    c = n / 2
    t.hd.rectangle([0, 0, n * SS, n * SS], fill=70)
    ring(t.hd, *t.s(c, c, c - 1), 7 * SS, 200)
    if kind != "ancient":
        for i in range(90):
            disc(t.hd, *polar(c * SS, c * SS, (c - 12) * SS, i * 4), 2.2 * SS, 190)
    if kind == "medal":
        pts = [polar(c * SS, c * SS, (78 if i % 2 == 0 else 34) * SS, i * 36) for i in range(10)]
        t.hd.polygon(pts, fill=170)
        ring(t.hd, *t.s(c, c, 82), 3 * SS, 200)
        legend = "FOR DISTINGUISHED SERVICE · 1917 ·"
    else:
        profile(t.hd, c * SS, (c + 6) * SS, 104 * SS * (1.0 if kind != "ancient" else 0.98), 165, 1 if kind != "gold" else -1)
        legend = {"silver": "ONE DOLLAR ★ LIBERTY ★ 1889 ★", "gold": "REGINA · FIDEI · 1874 · SOVEREIGN ·", "ancient": "IMP · CAES · AVGVSTVS · DIVI · F ·"}[kind]
    f = font("Bold", 15 * SS)
    for i, ch in enumerate(legend):
        a = i * 360 / len(legend) + 180
        im = Image.new("L", (24 * SS, 24 * SS), 0)
        ImageDraw.Draw(im).text((12 * SS, 12 * SS), ch, font=f, fill=255, anchor="mm")
        im = im.rotate(-a, resample=Image.BICUBIC)
        x, y = polar(c * SS, c * SS, (c - 26) * SS, a)
        t.height.paste(180, (int(x - im.width / 2), int(y - im.height / 2)), im)
    t.height = t.height.filter(ImageFilter.GaussianBlur((1.6 if kind != "ancient" else 4) * SS))
    # Tarnish settles in the recesses.
    h = np.asarray(t.height, float) / 255
    dirt = np.clip(1.25 - h * 1.1, 0.0, 1) * (0.55 if kind == "ancient" else 0.38)
    a = np.asarray(t.img, float) * (1 - dirt[..., None])
    if kind == "ancient":
        a = a * (0.75 + 0.35 * noise(n * SS, 1.2, 300)[..., None])
    t.img = Image.fromarray(a.clip(0, 255).astype(np.uint8))
    t.strength = 7
    return t


def card():
    t = Tile(184, 256, "#1d1b2e", smooth=0.8)
    t.d.rounded_rectangle(t.s(6, 6, 178, 250), 8 * SS, fill="#d9b04a")
    t.d.rounded_rectangle(t.s(12, 12, 172, 244), 6 * SS, fill="#f6edd3")
    t.gradient("#19244d", "#c04c3a", (18, 36, 166, 146))
    c = (92, 96)
    for i in range(18):
        a = polar(c[0] * SS, c[1] * SS, 90 * SS, i * 20)
        b = polar(c[0] * SS, c[1] * SS, 90 * SS, i * 20 + 9)
        t.d.polygon([c[0] * SS, c[1] * SS, *a, *b], fill="#e8a33d")
    t.d.rectangle(t.s(12, 146, 172, 244), fill="#f6edd3")
    t.d.rectangle(t.s(12, 12, 172, 36), fill="#f6edd3")
    t.d.rectangle(t.s(12, 36, 18, 146), fill="#f6edd3")
    t.d.rectangle(t.s(166, 36, 172, 146), fill="#f6edd3")
    for x0, x1, col in ((0, 6, "#1d1b2e"), (178, 184, "#1d1b2e"), (6, 12, "#d9b04a"), (172, 178, "#d9b04a")):
        t.d.rectangle(t.s(x0, 30, x1, 160), fill=col)
    # A griffin-like silhouette.
    t.d.polygon([v * SS for v in (56, 138, 66, 104, 50, 78, 78, 88, 88, 66, 84, 54, 98, 46, 112, 56, 106, 66, 128, 58, 146, 74, 124, 84, 126, 110, 136, 138, 112, 124, 92, 128, 76, 124)], fill="#20142c")
    disc(t.d, *t.s(99, 55, 2.4), "#ffdf6b")
    t.text(22, 25, "Dusk Gryphon", 13, "#201a14", "Bold", "lm")
    t.text(162, 25, "120", 13, "#b03a2e", "Black", "rm")
    for i, w in enumerate((130, 142, 96)):
        t.d.rectangle(t.s(24, 164 + i * 13, 24 + w, 168 + i * 13), fill="#8d8371")
    t.text(24, 232, "FIRST EDITION · 1996", 8, "#6d6455", "SemiBold", "lm")
    disc(t.d, *t.s(156, 230, 7), "#d9b04a")
    return t


def comic():
    """A made-up comic: our own hero, our own title."""
    t = Tile(172, 256, "#f2c230", smooth=0.6)
    c = (88, 158)
    for i in range(16):
        t.d.polygon([c[0] * SS, c[1] * SS, *polar(c[0] * SS, c[1] * SS, 190 * SS, i * 22.5), *polar(c[0] * SS, c[1] * SS, 190 * SS, i * 22.5 + 11)], fill="#ea7a2a")
    for y in range(70, 256, 7):  # printing dots
        for x in range(4 + (y // 7 % 2) * 3, 172, 7):
            disc(t.d, *t.s(x, y, 1.0), "#d9562a")
    # The hero: a heron in iron, wings wide.
    wing = [(86, 128), (60, 112), (30, 106), (6, 116), (22, 122), (10, 134), (30, 136), (22, 150), (42, 148), (40, 162), (58, 156), (70, 166)]
    for s in (1, -1):
        t.d.polygon([v * SS for x, y in wing for v in (88 + (x - 88) * s, y)], fill="#1d3557")
        t.d.polygon([v * SS for x, y in wing[:7] for v in (88 + (x - 88) * s * 0.9, y + 3)], fill="#3f6fa3")
    t.d.polygon([v * SS for v in (74, 130, 102, 130, 106, 176, 96, 206, 80, 206, 70, 176)], fill="#25476e")
    t.d.polygon([v * SS for v in (82, 132, 94, 132, 96, 180, 88, 196, 80, 180)], fill="#e8e3d0")
    t.d.line([v * SS for v in (88, 132, 84, 110, 94, 98)], fill="#25476e", width=11 * SS)
    disc(t.d, *t.s(95, 94, 9), "#25476e")
    t.d.polygon([v * SS for v in (101, 88, 136, 97, 101, 100)], fill="#e9b93b")
    disc(t.d, *t.s(98, 92, 2.4), "#fff6d8")
    for x in (82, 94):
        t.d.line([v * SS for v in (x, 204, x - 3, 226, x + 7, 228)], fill="#16263b", width=3 * SS)
    t.d.rectangle(t.s(0, 0, 172, 66), fill="#b7202c")
    t.text(96, 20, "THE IRON", 19, "#fff3d6", "Black", height=150)
    t.text(96, 46, "HERON", 34, "#f7d14a", "Black", height=150)
    t.d.rectangle(t.s(5, 6, 31, 60), fill="#fff3d6")
    t.text(18, 20, "No.", 9, "#16171a", "Bold")
    t.text(18, 35, "1", 22, "#b7202c", "Black")
    t.text(18, 52, "10c", 9, "#16171a", "Bold")
    t.d.rectangle(t.s(0, 236, 172, 256), fill="#16171a")
    t.text(86, 246, "STORM OVER THE HARBOUR!", 10, "#f7d14a", "Black")
    t.grain(0.16, 1.1, 6)
    return t


def cartridge():
    t = Tile(144, 128, "#2b1b4d", smooth=0.7)
    t.gradient("#2b1b4d", "#d2477a", (0, 0, 144, 84))
    disc(t.d, *t.s(108, 34, 16), "#f7c64a")
    t.d.polygon([v * SS for v in (0, 84, 26, 48, 50, 72, 78, 40, 108, 78, 126, 60, 144, 84)], fill="#3b2566")
    # A badger on the run, in big pixels.
    art = ("...kkkkk....", "..kwkkwkkk..", "kkkwkkwkkkk.", ".gggggggggkk", ".gggggggggg.", ".kk.kk.kk.k.")
    for j, row in enumerate(art):
        for i, ch in enumerate(row):
            if ch != ".":
                t.d.rectangle(t.s(36 + i * 5, 54 + j * 5, 41 + i * 5, 59 + j * 5), fill={"k": "#17151c", "w": "#f4f1e8", "g": "#8c8f9a"}[ch])
    t.d.rectangle(t.s(0, 84, 144, 128), fill="#f4f1e8")
    t.text(72, 98, "BADGER DASH", 17, "#b7202c", "Black")
    t.text(72, 116, "1 PLAYER · 32 KB", 9, "#2b1b4d", "Bold")
    return t


def radio():
    t = Tile(288, 88, "#efe2bd", smooth=0.75)
    t.emissive, t.strength = True, 1.0
    t.gradient("#fff0c4", "#e9cf8e")
    for y, name, lo, hi in ((24, "FM", 88, 108), (62, "AM", 54, 160)):
        t.text(18, y, name, 12, "#7a2318", "Black")
        t.d.line(t.s(38, y + 9, 276, y + 9), fill="#3a2716", width=SS)
        for i in range(41):
            t.d.line(t.s(42 + i * 5.75, y + 9, 42 + i * 5.75, y + (3 if i % 5 == 0 else 6)), fill="#3a2716", width=SS)
        for i in range(0, 9):
            t.text(42 + i * 28.7, y - 5, str(round(lo + (hi - lo) * i / 8)), 10, "#3a2716", "Bold")
    t.d.line(t.s(168, 6, 168, 82), fill="#c4281f", width=3 * SS)
    return t


def compass():
    n = 224
    t = Tile(n, n, "#efe6cc", smooth=0.5)
    c = n / 2
    ring(t.d, *t.s(c, c, c - 6), 2 * SS, "#2b241a")
    for i in range(72):
        a, b = polar(c * SS, c * SS, (c - 10) * SS, i * 5), polar(c * SS, c * SS, (c - (22 if i % 6 == 0 else 15)) * SS, i * 5)
        t.d.line([*a, *b], fill="#2b241a", width=SS * (2 if i % 6 == 0 else 1))
    for i in range(8):
        deg, r = i * 45, 74 if i % 2 == 0 else 46
        tip, l, rr = polar(c * SS, c * SS, r * SS, deg), polar(c * SS, c * SS, 12 * SS, deg - 45), polar(c * SS, c * SS, 12 * SS, deg + 45)
        t.d.polygon([c * SS, c * SS, *l, *tip], fill="#8b2f22" if i % 2 == 0 else "#2b241a")
        t.d.polygon([c * SS, c * SS, *rr, *tip], fill="#d9c79c")
    for ch, deg in zip("NESW", (0, 90, 180, 270)):
        t.text(*polar(c, c, 86, deg), ch, 18, "#2b241a", "Black")
    t.grain(0.2, 1.4, 7)
    return t


def vase():
    """Blue-and-white pattern that wraps around the vase."""
    w, h = 512, 320
    t = Tile(w, h, "#f3f5f7", smooth=0.9)
    blue, light = "#1f3f8f", "#5b7fc4"
    for y0, y1, col in ((8, 14, blue), (20, 23, blue), (296, 302, blue), (308, 312, blue)):
        t.d.rectangle(t.s(0, y0, w, y1), fill=col)
    for i in range(16):
        x = i * 32 + 16
        t.d.pieslice(t.s(x - 16, 262, x + 16, 326), 180, 360, outline=blue, width=2 * SS)
        t.d.pieslice(t.s(x - 9, 274, x + 9, 320), 180, 360, fill=light)
        t.d.arc(t.s(x - 14, 20, x + 14, 52), 0, 180, fill=blue, width=2 * SS)
        disc(t.d, *t.s(x, 42, 3), blue)
    for k in range(4):
        cx = 64 + k * 128
        stem = [((cx + 34 * math.sin(v / 26 + k)) * SS, v * SS) for v in range(66, 256, 3)]
        t.d.line(stem, fill=blue, width=3 * SS)
        for j, v in enumerate(range(78, 250, 22)):
            x = cx + 34 * math.sin(v / 26 + k)
            side = 1 if j % 2 else -1
            leaf = [(0, 0), (12 * side, -9), (27 * side, -7), (14 * side, 4)]
            t.d.polygon([((x + a) * SS, (v + b) * SS) for a, b in leaf], fill=blue if j % 3 else light)
        for v, r in ((110, 21), (196, 16)):
            x = cx - 30 + 34 * math.sin(v / 26 + k) * 0.3
            for i in range(8):
                disc(t.d, *polar(x * SS, v * SS, r * 0.72 * SS, i * 45), r * 0.42 * SS, light if i % 2 else blue)
            disc(t.d, *t.s(x, v, r * 0.45), "#f3f5f7")
            disc(t.d, *t.s(x, v, r * 0.25), blue)
    t.img = t.img.filter(ImageFilter.GaussianBlur(0.8 * SS))
    return t


def sign_open():
    t = Tile(256, 128, "#120d0a", smooth=0.8)
    for blur, col in ((9, "#ff3d2e"), (0, "#ffd9c8")):
        layer = Image.new("RGB", t.img.size)
        ImageDraw.Draw(layer).text((128 * SS, 64 * SS), "OPEN", font=font("Medium", 62 * SS), fill=col, anchor="mm")
        ImageDraw.Draw(layer).rounded_rectangle(t.s(10, 10, 246, 118), 22 * SS, outline="#2f8dff" if blur else "#cfe6ff", width=4 * SS)
        if blur:
            layer = layer.filter(ImageFilter.GaussianBlur(blur * SS))
        t.img = ImageChops.lighter(t.img, layer)
    t.emissive = True
    return t


def sign_shop():
    t = Tile(1024, 192, "#17231c", smooth=0.55)
    t.d.rectangle(t.s(8, 8, 1016, 184), outline="#c99a45", width=4 * SS)
    t.d.rectangle(t.s(16, 16, 1008, 176), outline="#c99a45", width=SS)
    t.text(512, 84, "PAWN SHOP EMPIRE", 76, "#e2b65c", "Black", height=210)
    t.text(512, 150, "BUY  ·  SELL  ·  APPRAISE", 24, "#d8cba8", "SemiBold", height=180)
    for x in (62, 962):
        for dx, dy in ((0, -22), (-16, 8), (16, 8)):
            disc(t.d, *t.s(x + dx, 96 + dy, 14), "#e2b65c")
            disc(t.hd, *t.s(x + dx, 96 + dy, 14), 220)
    return t


def poster(k):
    t = Tile(160, 216, smooth=0.3)
    if k == 0:
        t.gradient("#e8dcc0", "#d7c39a")
        t.text(80, 40, "WE BUY", 26, "#7a2318", "Black")
        t.text(80, 82, "GOLD", 48, "#a87a1f", "Black")
        t.d.polygon([v * SS for v in (36, 168, 124, 168, 112, 122, 48, 122)], fill="#c9982f")
        t.d.polygon([v * SS for v in (48, 122, 112, 122, 104, 114, 56, 114)], fill="#ecc868")
        t.text(80, 192, "FAIR PRICES", 13, "#3a2c1c", "Bold")
    elif k == 1:
        t.gradient("#14263b", "#294d63")
        disc(t.d, *t.s(112, 52, 20), "#f1d59a")
        for i, c in enumerate(("#27506b", "#1c3d54", "#122a3b")):
            y = 110 + i * 30
            t.d.polygon([(0, 216 * SS)] + [(x * SS, (y + 20 * math.sin(x / 24 + i * 2)) * SS) for x in range(0, 161, 4)] + [(160 * SS, 216 * SS)], fill=c)
        t.text(80, 196, "HARBOUR, 1931", 11, "#dfe7ea", "SemiBold")
    else:
        t.gradient("#efe5cf", "#e2d3b0")
        t.d.rectangle(t.s(10, 10, 150, 206), outline="#5e4a2b", width=2 * SS)
        t.text(80, 40, "LICENSED", 17, "#3b2d18", "Black")
        t.text(80, 58, "PAWNBROKER", 13, "#3b2d18", "Bold")
        for i, w in enumerate((104, 112, 96, 108, 70)):
            t.d.rectangle(t.s(80 - w / 2, 82 + i * 12, 80 + w / 2, 85 + i * 12), fill="#8a7a5c")
        disc(t.d, *t.s(80, 172, 17), "#a8322a")
        ring(t.d, *t.s(80, 172, 12), SS, "#d9776b")
    t.grain(0.18, 1.5, 20 + k)
    return t


def label(kind):
    if kind == "serial":
        t = Tile(160, 64, "#c9ccd1", metallic=0.6, smooth=0.5)
        t.text(80, 20, "S/N 7Q4-21885-K", 14, "#22252a", "Bold")
        for i, w in enumerate(rng(3).integers(1, 4, 40)):
            t.d.rectangle(t.s(20 + i * 3, 34, 20 + i * 3 + w * 0.8, 56), fill="#22252a")
        return t
    t = Tile(96, 64, "#f4ecd8", smooth=0.25)
    t.d.rectangle(t.s(3, 3, 93, 61), outline="#b98a35", width=SS)
    t.text(48, 32, "$", 38, "#7a2318", "Black")
    return t


def typekeys():
    t = Tile(256, 104, "#0d0c0b", smooth=0.6)
    for j, row in enumerate(("QWERTYUIO", "ASDFGHJKL", "ZXCVBNM.,")):
        for i, ch in enumerate(row):
            x, y = 14 + i * 28, 18 + j * 34
            disc(t.d, *t.s(x, y, 13), "#c9b98f")
            disc(t.d, *t.s(x, y, 11), "#f1ead6")
            t.text(x, y, ch, 15, "#15120f", "Bold")
    return t


def robot():
    t = Tile(160, 160, "#c23a2b", smooth=0.7, metallic=0.2)
    t.d.rounded_rectangle(t.s(14, 14, 146, 76), 8 * SS, fill="#e8c14a", outline="#3a1b12", width=2 * SS)
    for i, c in enumerate(("#3f8f5b", "#d8d2c2", "#3a6ea5")):
        ring(t.d, *t.s(40 + i * 40, 45, 15), 3 * SS, "#3a1b12")
        disc(t.d, *t.s(40 + i * 40, 45, 13), c)
        t.d.line([*t.s(40 + i * 40, 45), *polar((40 + i * 40) * SS, 45 * SS, 11 * SS, (40, 120, 300)[i])], fill="#1a1410", width=2 * SS)
    for i in range(4):
        disc(t.d, *t.s(34 + i * 30, 98, 8), ("#efe6cc", "#e8c14a", "#efe6cc", "#e8c14a")[i])
    t.text(80, 134, "ROBO-7", 24, "#f3ecd8", "Black", height=170)
    return t


def pearl_card():
    t = Tile(96, 96, "#f6f2ea", smooth=0.9)
    return t


TILES = {
    "phone_a": lambda: phone(0), "phone_b": lambda: phone(1), "tablet": tablet, "laptop_office": lambda: laptop(False), "laptop_game": lambda: laptop(True),
    "keyboard": lambda: keyboard(False), "keyboard_rgb": lambda: keyboard(True), "console": console,
    "dial_field": lambda: dial("field"), "dial_diver": lambda: dial("diver"), "dial_dress": lambda: dial("dress"), "dial_clock": lambda: dial("clock"),
    "coin_silver": lambda: coin("silver"), "coin_gold": lambda: coin("gold"), "coin_ancient": lambda: coin("ancient"), "medal": lambda: coin("medal"),
    "card": card, "compass": compass, "vase": vase, "sign_open": sign_open, "sign_shop": sign_shop,
    "poster_gold": lambda: poster(0), "poster_harbour": lambda: poster(1), "poster_licence": lambda: poster(2),
    "serial": lambda: label("serial"), "price": lambda: label("price"), "typekeys": typekeys, "robot": robot,
}
# Packed below the others, so that adding one moves no picture that exported models already point at.
LATER = {"comic": comic, "cartridge": cartridge, "radio": radio, "dial_pocket": lambda: dial("pocket")}


def main():
    tiles = {k: f() for k, f in {**TILES, **LATER}.items()}
    atlas = {c: Image.new(m, (SIZE, SIZE), v) for c, m, v in (("A", "RGB", 0), ("N", "RGB", (128, 128, 255)), ("M", "RGBA", (0, 255, 0, 128)), ("E", "RGB", 0))}
    pad, x, y, shelf, rects = 6, 6, 6, 0, {}
    for name, t in sorted(tiles.items(), key=lambda kv: (kv[0] in LATER, -kv[1].h)):
        if x + t.w + pad > SIZE or (name in LATER and t.h > shelf > 0):
            x, y, shelf = pad, y + shelf + pad * 2, 0
        assert y + t.h + pad <= SIZE, f"atlas full at {name}"
        size = (t.w, t.h)
        img = t.img.resize(size, Image.LANCZOS)
        n = normal_map(np.asarray(t.height.resize(size, Image.LANCZOS), float) / 255, t.strength, wrap=False)
        mask = Image.merge("RGBA", (t.metal.resize(size), Image.new("L", size, 255), Image.new("L", size, 0), t.smooth.resize(size)))
        # Bleed the border outwards so mip levels do not mix neighbours.
        big = (t.w + pad * 2, t.h + pad * 2)
        for ch, src in (("A", img), ("N", Image.fromarray((n * 255).astype(np.uint8))), ("M", mask), ("E", img if t.emissive else None)):
            if src is not None:
                atlas[ch].paste(src.resize(big, Image.NEAREST), (x - pad, y - pad))
                atlas[ch].paste(src, (x, y))
        rects[name] = [x / SIZE, 1 - (y + t.h) / SIZE, (x + t.w) / SIZE, 1 - y / SIZE]
        x += t.w + pad * 2
        shelf = max(shelf, t.h)
    out = TEX / "Library"
    save_rgb(np.asarray(atlas["A"], float) / 255, out / "decals_A.jpg", 94)
    save_rgb(np.asarray(atlas["E"], float) / 255, out / "decals_E.jpg", 90)
    atlas["N"].save(out / "decals_N.png", optimize=True)
    atlas["M"].save(out / "decals_M.png", optimize=True)
    BUILD.mkdir(exist_ok=True)
    (BUILD / "decals.json").write_text(json.dumps(rects, indent=1))
    print(f"{len(rects)} decals, atlas used to row {y + shelf}")


if __name__ == "__main__":
    main()
