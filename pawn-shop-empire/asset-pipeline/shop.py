"""The shop: interior, storefront, street, storage room, office and every upgrade as its own named object.
Unity shows or hides `up_<upgrade>_<level>` objects by level. Positions of cameras, display slots, lights and
walking points are written to shop_layout.json. Centimetres; +X right, street side is -Y, the player works at +Y."""

import json
import math
import sys
from concurrent.futures import ProcessPoolExecutor

import numpy as np

import kit
from common import ART, BUILD
from kit import Kit, circle, export_fbx, rounded, smooth_curve, to_unity, triangles
from products import light_scene  # noqa: F401  (registers product builders for the preview)
import products

import bpy  # noqa: E402

UP = (90, 0, 0)
SETS = {}
SLOTS, STORE = [], []
X0, X1, Y0, Y1, H = -400, 400, -350, 350, 310


def piece(pivot=None):
    def deco(f):
        SETS[f.__name__] = (f, pivot)
        return f

    return deco


def local(k, x, y, z=0):
    from mathutils import Vector

    return [round(c, 3) for c in (k.xf @ Vector((x, y, z)))]


# ------------------------------------------------------------------ building


def panelled(k, a, b, at, face, height=95):
    """Wainscot from a to b along a wall. `face` is the direction the panels look."""
    ln = b - a
    k.move(at, (0, 0, {"-y": 0, "+x": 90, "+y": 180, "-x": -90}[face]))
    mid = (a + b) / 2
    k.box((ln, 2.5, height), (mid, -1.25, height / 2), "walnut_env", grain="x")
    k.box((ln, 4.5, 14), (mid, -2.2, 7), "walnut_env", bevel=0.8, seg=1)
    k.box((ln, 6.0, 4), (mid, -3.0, height), "walnut_env", bevel=1.2, seg=2)
    n = max(1, round(ln / 62))
    w = ln / n
    for i in range(n):
        x = a + w * (i + 0.5)
        ow, oh = w - 14, height - 34
        for bx, bz, sx, sz in ((0, oh / 2, ow, 2.2), (0, -oh / 2, ow, 2.2), (ow / 2, 0, 2.2, oh), (-ow / 2, 0, 2.2, oh)):
            k.box((sx, 1.8, sz), (x + bx, -3.0, 53 + bz), "walnut_env", bevel=0.6, seg=1)
    k.move()


@piece()
def room(k):
    k.box((800, 700, 6), (0, 0, -3), "floor")
    k.box((820, 720, 6), (0, 0, H + 3), "plaster_white")
    t = 3
    k.box((t, 700, H), (X0 - t / 2, 0, H / 2), "wallpaper")
    k.box((t, 700, H), (X1 + t / 2, 0, H / 2), "wallpaper")
    for a, b, lo, hi in ((X0, -60, 0, H), (50, X1, 0, H), (-60, 50, 212, H)):  # back wall with the storage door
        k.box((b - a, t, hi - lo), ((a + b) / 2, Y1 + t / 2, (lo + hi) / 2), "wallpaper")
    for a, b, lo, hi in ((X0, -330, 0, H), (-330, 20, 0, 62), (-330, 200, 252, H), (20, 90, 0, 252), (200, X1, 0, H)):
        k.box((b - a, t, hi - lo), ((a + b) / 2, Y0 - t / 2, (lo + hi) / 2), "wallpaper")
    panelled(k, Y0, Y1, (X0, 0, 0), "+x")
    panelled(k, -Y1, -Y0, (X1, 0, 0), "-x")
    panelled(k, X0, -68, (0, Y1, 0), "-y")
    panelled(k, 58, X1, (0, Y1, 0), "-y")
    panelled(k, 330, 400, (0, Y0, 0), "+y")
    panelled(k, -400, -208, (0, Y0, 0), "+y")
    panelled(k, -82, -28, (0, Y0, 0), "+y")
    panelled(k, -12, 330, (0, Y0, 0), "+y", 60)
    prof = [(0, 0), (12, 0), (11, -2.5), (6, -5), (3.5, -9), (2.5, -13), (0, -14)]  # cornice
    for (x, y, a, ln) in ((0, Y1, 0, 800), (0, Y0, 180, 800), (X0, 0, 90, 700), (X1, 0, -90, 700)):
        k.move((x, y, H), (0, 0, a))
        k.prism([(-u, v) for u, v in prof][::-1], ln, (0, 0, 0), "plaster_white", (90, 0, 90))
    k.move()
    for y in (-230, 0, 230):
        k.box((800, 16, 13), (0, y, H - 6.5), "walnut_env", bevel=1.5, seg=1)


@piece()
def window_frame(k):
    k.box((362, 26, 6), (-155, Y0 - 7, 60), "walnut_env", bevel=1.5)
    k.box((362, 20, 9), (-155, Y0 - 8, 253), "walnut_env", bevel=1.5)
    for x in (-331, -213, -97, 21):
        k.box((9 if x in (-331, 21) else 5, 16, 190), (x, Y0 - 8, 157), "walnut_env", bevel=1, grain="z")
    k.box((350, 12, 5), (-155, Y0 - 8, 212), "walnut_env", bevel=1)
    k.box((354, 58, 5), (-155, -318, 64), "walnut_env", bevel=1.2)  # display platform behind the glass
    k.box((346, 50, 1), (-155, -319, 67), "velvet_green")
    for x in (90, 200):
        k.box((9, 22, 252), (x, Y0 - 8, 126), "walnut_env", bevel=1, grain="z")
    k.box((118, 22, 6), (145, Y0 - 8, 222), "walnut_env", bevel=1)
    k.box((118, 22, 7), (145, Y0 - 8, 252), "walnut_env", bevel=1)
    k.box((110, 34, 2), (145, Y0 - 8, 1), "steel", bevel=0.5, seg=1)


@piece()
def window_glass(k):
    k.box((350, 0.8, 192), (-155, Y0 - 10, 157), "glass")
    k.box((110, 0.8, 30), (145, Y0 - 10, 237), "glass")


@piece(pivot=(195, Y0 - 8, 0))
def door_leaf(k):
    y = Y0 - 8
    for x in (100, 190):
        k.box((13, 5, 216), (x, y, 110), "mahogany", bevel=0.8, grain="z")
    for z, h in ((8, 30), (212, 14), (92, 12)):
        k.box((80, 5, h), (145, y, z + (h / 2 if z == 8 else 0)), "mahogany", bevel=0.8)
    k.box((78, 3, 50), (145, y, 62), "mahogany", bevel=0.5)
    k.box((60, 4, 34), (145, y, 62), "mahogany", bevel=1.4)
    k.box((78, 0.8, 108), (145, y, 152), "glass")
    for s in (-1, 1):
        k.tube(smooth_curve([(108, y + s * 3, 100), (108, y + s * 8, 102), (108, y + s * 8, 122), (108, y + s * 3, 124)], 5), 1.0, "brass_bright", 10)
        k.prism(rounded(5, 30, 1.5, 3), 0.6, (108, y + s * 2.9, 111), "brass_bright", UP, bevel=0.15)
    k.decal("sign_open", 34, 17, (145, y - 1.2, 176), UP)
    k.decal("sign_open", 34, 17, (145, y + 1.2, 176), (90, 0, 180))


@piece()
def door_storage(k):
    k.move((-5, Y1, 0))
    for x in (-58, 58):
        k.box((12, 8, 218), (x, -2, 109), "walnut_env", bevel=1.2, grain="z")
    k.box((132, 9, 14), (0, -2, 219), "walnut_env", bevel=1.5)
    k.box((104, 5, 210), (0, 1, 105), "mahogany", bevel=0.6, grain="z")
    for x in (-25, 25):
        for z, h in ((52, 70), (150, 92)):
            k.box((36, 3, h), (x, -2, z), "mahogany", bevel=1.3, grain="z")
    k.sphere(3.2, (43, -7, 102), "brass_bright", (1, 0.8, 1), seg=16, rings=10)
    k.cyl(3.0, 1, (43, -3.8, 102), "brass_bright", UP, seg=18, bevel=0.2)


@piece()
def counter(k):
    k.box((332, 66, 92), (0, 95, 46), "mahogany", bevel=0.5)
    k.box((336, 70, 10), (0, 95, 5), "mahogany", bevel=1)
    for i in range(5):
        x = -132 + i * 66
        for bx, bz, sx, sz in ((0, 27, 52, 3), (0, -27, 52, 3), (25, 0, 3, 57), (-25, 0, 3, 57)):
            k.box((sx, 2.4, sz), (x + bx, 61.5, 50 + bz), "mahogany", bevel=0.8, seg=1)
        k.box((34, 2, 38), (x, 61.6, 50), "walnut", bevel=0.9)
    for i in range(6):
        k.lathe([(0, 0), (3.4, 0), (3.4, 4), (2.4, 6), (2.2, 40), (2.6, 70), (3.5, 74), (3.5, 78), (0, 78)], (-165 + i * 66, 61, 10), "mahogany", seg=16)
    k.box((352, 84, 5.5), (0, 95, 96.5), "walnut", bevel=1.6, seg=3)
    k.box((150, 60, 0.6), (0, 95, 99.4), "leather_green", bevel=0.2, seg=1)
    k.tube([(-75, 65, 99.6), (75, 65, 99.6), (75, 125, 99.6), (-75, 125, 99.6)], 0.35, "brass_bright", 6, closed=True)
    k.tube([(-150, 46, 16), (150, 46, 16)], 2, "brass_bright", 12)
    for x in (-140, -47, 47, 140):
        k.tube([(x, 61, 16), (x, 46, 16)], 1.3, "brass_bright", 8)
    for x in (-110, 0, 110):  # drawers on the shopkeeper's side
        for z in (70, 44, 18):
            k.box((98, 2.4, 22), (x, 128.6, z), "mahogany", bevel=0.8)
            k.sphere(1.6, (x, 131, z), "brass_bright", seg=12, rings=8)


@piece()
def tray(k):
    k.prism(rounded(46, 32, 4, 5), 0.8, (0, 92, 100.1), "leather_brown", bevel=0.25)
    k.prism(rounded(42, 28, 3, 5), 0.5, (0, 92, 100.5), "velvet_green", bevel=0.1)
    ring = [(x, 92 + y, 101.2) for x, y in rounded(45, 31, 3.8, 5)]
    k.tube(ring, 0.8, "leather_brown", 8, closed=True)


@piece()
def register(k):
    k.move((-118, 96, 99.3), (0, 0, 180))
    k.box((40, 34, 3), (0, 0, 1.5), "mahogany", bevel=0.8)
    k.box((38, 32, 9), (0, 0, 7.5), "brass", bevel=0.6)
    side = [(-14, 0), (14, 0), (14, 24), (8, 27), (0, 20), (-7, 9), (-14, 4)]
    k.prism(side, 34, (0, 0, 12), "brass", (90, 0, 90), bevel=0.8)
    for r in range(3):
        for c in range(6):
            y, z = -10.5 + r * 4.2, 16.5 + r * 4.4
            k.cyl(1.15, 1.0, (-11 + c * 4.4, y - 1, z + 1), "paint_cream", (32, 0, 0), seg=14, bevel=0.2)
            k.cyl(0.3, 2.4, (-11 + c * 4.4, y, z), "steel", (32, 0, 0), seg=6)
    k.box((30, 12, 11), (0, 6, 42), "brass", bevel=1.2)
    k.box((24, 0.8, 6.5), (0, -0.2, 42.5), "glass_black", bevel=0.2)
    k.decal("price", 9, 6, (0, -0.75, 42.5), UP)
    k.lathe([(0, 0), (5, 0), (4, 2), (1, 3.4), (1.4, 5), (0, 6)], (0, 6, 47.5), "brass_bright", seg=18)
    k.tube(smooth_curve([(18, 0, 22), (22, -1, 22), (23, -4, 26), (23, -5, 33)], 5), 0.8, "steel", 8)
    k.sphere(2.0, (23, -5, 34.5), "ebony", seg=14, rings=8)


@piece(pivot=(-118, 96, 99.3))
def register_drawer(k):
    k.move((-118, 96, 99.3), (0, 0, 180))
    k.box((34, 30, 7), (0, -1.6, 7.4), "brass", bevel=0.4)
    k.box((34.5, 1.4, 8), (0, -16.8, 7.4), "brass_bright", bevel=0.4)
    k.sphere(1.3, (0, -18.4, 7.4), "brass_bright", seg=12, rings=8)


@piece()
def counter_props(k):
    # banker's lamp
    k.move((104, 104, 99.3))
    k.lathe([(0, 0), (9, 0), (9.4, 1), (8, 2.2), (2, 3.4), (1.1, 6), (1.0, 26), (1.8, 27), (1.0, 28), (0, 36)], mat="brass_bright", seg=28)
    prof = [(-7, 0), (-6.6, 3.4), (-4, 6.8), (0, 8.2), (4, 6.8), (6.6, 3.4), (7, 0), (6.2, 0), (5.8, 3), (3.6, 6), (0, 7.3), (-3.6, 6), (-5.8, 3), (-6.2, 0)]
    k.prism(prof[::-1], 28, (0, 2, 29.5), "lamp_green", (90, 0, 90), bevel=0.2)
    k.box((20, 2.4, 2.4), (0, 2, 32), "lamp_bulb", bevel=0.8)
    # ledger and pen
    k.move((-62, 108, 99.4), (0, 0, 12))
    k.box((25, 32, 0.6), (0, 0, 0.3), "leather_brown", bevel=0.15, seg=1)
    k.box((24, 31, 1.8), (0, 0, 1.5), "paper", bevel=0.2, seg=1)
    k.box((0.4, 31, 0.2), (0, 0, 2.4), "plastic_grey")
    for i in range(9):
        for s in (-1, 1):
            k.box((8.5, 0.25, 0.06), (s * 6, 11 - i * 2.6, 2.42), "plastic_grey")
    k.tube([(14.5, -8, 0.7), (15.8, 5, 0.7)], [0.25, 0.6, 0.6], "paint_blue", 8)
    # service bell
    k.move((62, 66, 99.4))
    k.lathe([(0, 0), (4.6, 0), (4.6, 0.8), (4.0, 1.2), (3.9, 2), (3.4, 4), (2, 5.2), (0.5, 5.6), (0.5, 6.4), (0.9, 6.6), (0.9, 7), (0, 7.1)], mat="brass_bright", seg=28)
    # business cards
    k.move((40, 118, 99.4), (0, 0, -8))
    k.box((10, 4, 1), (0, 0, 0.5), "walnut", bevel=0.2)
    k.box((8.6, 1.6, 5), (0, 0, 3.2), "paper", (-14, 0, 0))


@piece()
def pendants(k):
    for x, y in LAMPS:
        k.cyl(5, 3, (x, y, H - 14), "brass", seg=20, bevel=0.6)
        k.tube([(x, y, H - 14), (x, y, 258)], 0.5, "metal_black", 6)
        k.lathe([(2.5, 26), (3.2, 24), (5, 20), (14, 10), (21, 1), (21.6, 0), (20.6, 0), (13.4, 9), (4.4, 18.6), (0, 19)], (x, y, 234), "paint_green", seg=32)
        k.torus(21.3, 0.5, (x, y, 234.2), "brass_bright", seg=32, rseg=6)
        k.sphere(5, (x, y, 243), "lamp_bulb", seg=16, rings=10)


LAMPS = [(-200, -120), (200, -120), (0, 105), (-255, 225), (255, 225)]


@piece()
def wall_decor(k):
    for name, x, z, w in (("poster_licence", 345, 188, 34), ("poster_harbour", 128, 190, 42)):
        h = w * 1.35
        k.box((w + 6, 3, h + 6), (x, Y1 - 1.5, z), "mahogany", bevel=0.8)
        k.decal(name, w, h, (x, Y1 - 3.05, z), UP)
    k.box((52, 2, 68), (55, Y0 + 1, 170), "brass", bevel=0.5)
    k.decal("poster_gold", 48, 64.8, (55, Y0 + 2.05, 170), (90, 0, 180))
    k.move((-130, Y1 - 1, 228))
    k.lathe([(0, 0), (19, 0), (21, 1), (21, 3), (19, 4.4), (18, 3.2)], (0, 0, 0), "mahogany", UP, seg=44)
    k.decal("dial_clock", 36, 36, (0, -3.3, 0), UP, disc=True)


# ------------------------------------------------------------------ display furniture


def slot(k, level, x, y, z, w, h, d, yaw=0, glass=False):
    SLOTS.append(dict(level=level, at=local(k, x, y, z), yaw=yaw, size=[w, h, d]))


def cabinet(k, level, yaw):
    """130 wide glass cabinet, two shelves of two, front along local -Y, back on y=0."""
    k.box((132, 46, 66), (0, -23, 33), "mahogany", bevel=1)
    k.box((136, 49, 5), (0, -24, 68), "mahogany", bevel=1.4)
    k.box((136, 49, 7), (0, -24, 8), "mahogany", bevel=1.4)
    for x in (-32, 32):
        k.box((56, 2.4, 44), (x, -46.5, 39), "mahogany", bevel=1)
        k.box((40, 2.4, 28), (x, -47.4, 39), "walnut", bevel=1.1)
        k.sphere(1.5, (x * 0.2, -49, 42), "brass_bright", seg=12, rings=8)
    for x in (-64, 64):
        for y in (-3, -43):
            k.box((4, 4, 134), (x, y, 137), "mahogany", bevel=0.6, grain="z")
    k.box((136, 50, 8), (0, -24, 207), "mahogany", bevel=2)
    k.box((142, 54, 4), (0, -25, 213), "mahogany", bevel=1.2)
    k.box((124, 1.2, 132), (0, -1.6, 137), "velvet_green")
    k.box((124, 40, 1.6), (0, -23, 71.4), "velvet_green", bevel=0.2, seg=1)
    k.box((124, 40, 1.4), (0, -23, 136), "glass_shelf", bevel=0.2, seg=1)
    k.box((118, 2, 1), (0, -39, 202.4), "lamp_bulb")
    k.box((118, 1.6, 0.8), (0, -40, 134.8), "lamp_bulb")
    k.box((0.6, 38, 130), (-64, -23, 137), "glass")
    k.box((0.6, 38, 130), (64, -23, 137), "glass")
    for z in (72.3, 136.8):
        for x in (-31, 31):
            slot(k, level, x, -22, z, 56, 56, 34, yaw)


@piece()
def up_cabinets_0(k):
    k.move((X0 + 6, -60, 0), (0, 0, 90))
    cabinet(k, 0, 90)


@piece()
def up_cabinets_1(k):
    k.move((X0 + 3, 84, 0), (0, 0, 90))
    k.box((116, 2, 118), (0, -1, 160), "velvet_green", bevel=0.4)
    for x in (-59, 59):
        k.box((4, 4, 124), (x, -2, 160), "mahogany", bevel=0.8, grain="z")
    for z in (99, 221):
        k.box((122, 4, 5), (0, -2, z), "mahogany", bevel=0.8)
    for x in (-29, 29):
        k.box((40, 22, 3), (x, -12, 108), "mahogany", bevel=0.8)
        k.tube([(x - 5, -1, 178), (x - 5, -12, 178), (x - 5, -14, 181)], 0.7, "brass_bright", 8)
        k.tube([(x + 5, -1, 178), (x + 5, -12, 178), (x + 5, -14, 181)], 0.7, "brass_bright", 8)
        k.lathe([(1.4, 0), (4.5, -6), (4.2, -6), (1.1, -0.5)], (x, -15, 217), "brass_bright", (-24, 0, 0), seg=16)
        k.sphere(2.4, (x, -16.5, 212), "lamp_bulb", seg=10, rings=6)
        slot(k, 1, x, -12, 109.6, 54, 104, 24, 90)


@piece()
def up_cabinets_2(k):
    k.move((X0 + 6, -205, 0), (0, 0, 90))
    k.box((140, 42, 6), (0, -21, 78), "walnut", bevel=1.2)
    for x in (-62, 62):
        for y in (-4, -38):
            k.lathe([(0, 0), (2, 0), (2.4, 3), (2, 6), (3, 50), (3.6, 66), (3.6, 75), (0, 75)], (x, y, 0), "walnut", seg=14)
    k.box((128, 34, 3), (0, -21, 20), "walnut", bevel=0.8)
    for i, (x, m) in enumerate(((-45, "leather_brown"), (-30, "leather_green"), (22, "leather_black"), (40, "paint_red"))):
        k.box((11, 26, 22 + i * 2), (x, -20, 33 + i), m, bevel=1, seg=1)
    k.box((136, 2, 64), (0, -1, 116), "velvet_red", bevel=0.4)
    k.box((140, 26, 4), (0, -13, 150), "walnut", bevel=1)
    k.box((128, 2, 1), (0, -24, 147.6), "lamp_bulb")
    for x in (-45, 0, 45):
        slot(k, 2, x, -20, 81.2, 42, 62, 34, 90)


@piece()
def up_cabinets_3(k):
    for x in (-272, -155, -38):
        k.move((x, -318, 67))
        k.box((58, 40, 12), (0, 0, 6), "mahogany", bevel=1)
        k.box((54, 36, 1), (0, 0, 12.4), "velvet_red", bevel=0.2, seg=1)
        k.cyl(3, 4, (0, 16, 172), "brass_bright", (-150, 0, 0), seg=14)
        k.sphere(2.2, (0, 14.6, 170), "lamp_bulb", seg=10, rings=6)
        slot(k, 3, 0, 0, 13, 54, 74, 36, 0)
    k.move()


@piece()
def up_cabinets_4(k):
    k.move((X1 - 6, 62, 0), (0, 0, -90))
    cabinet(k, 4, -90)


@piece()
def up_cabinets_5(k):
    k.move((X1 - 6, -82, 0), (0, 0, -90))
    cabinet(k, 5, -90)


@piece()
def up_cabinets_6(k):
    k.move((-205, -165, 0), (0, 0, 180))
    k.box((150, 74, 10), (0, 0, 5), "mahogany", bevel=1)
    k.box((140, 64, 58), (0, 0, 39), "mahogany", bevel=1)
    for x in (-46, 0, 46):
        for s in (-1, 1):
            k.box((38, 2.4, 38), (x, s * 32.6, 40), "walnut", bevel=1)
    k.box((152, 76, 5), (0, 0, 70), "mahogany", bevel=1.4)
    k.box((146, 70, 1), (0, 0, 72.8), "velvet_green", bevel=0.2, seg=1)
    for x in (-74, 74):
        for y in (-36, 36):
            k.box((2.4, 2.4, 46), (x, y, 96), "brass_bright", bevel=0.4, grain="z")
    for y in (-36, 36):
        k.box((150, 2.4, 2.4), (0, y, 119), "brass_bright", bevel=0.4)
        k.box((146, 0.6, 44), (0, y, 96), "glass")
    for x in (-74, 74):
        k.box((2.4, 74, 2.4), (x, 0, 119), "brass_bright", bevel=0.4)
        k.box((0.6, 70, 44), (x, 0, 96), "glass")
    for x in (-54, -18, 18, 54):
        slot(k, 6, x, -4, 73.4, 34, 42, 50, 180)


# ------------------------------------------------------------------ workbench, tools, office


BENCH = (-255, Y1, 0)


@piece()
def up_bench_0(k):
    k.move(BENCH)
    k.box((180, 66, 6), (0, -35, 84), "walnut", bevel=1.2)
    k.box((120, 50, 1), (0, -36, 87.3), "leather_green", bevel=0.2, seg=1)
    for x in (-68, 68):
        k.box((40, 58, 78), (x, -34, 41), "mahogany", bevel=0.8)
        for z in (66, 42, 18):
            k.box((34, 2, 20), (x, -63.5, z), "mahogany", bevel=0.8)
            k.sphere(1.5, (x, -66, z), "brass_bright", seg=10, rings=6)
    k.cyl(20, 7, (0, -92, 52), "leather_brown", seg=26, bevel=2)
    k.cyl(2.4, 44, (0, -92, 26), "steel", seg=14)
    for i in range(5):
        a = 2 * math.pi * i / 5
        k.tube([(0, -92, 8), (24 * math.cos(a), -92 + 24 * math.sin(a), 3)], [2.2, 1.6], "iron_black", 8)


@piece()
def up_bench_1(k):
    k.move((BENCH[0] - 62, Y1 - 20, 87))
    k.cyl(9, 3, (0, 0, 1.5), "metal_black", seg=24, bevel=0.6)
    k.tube(smooth_curve([(0, 0, 3), (-6, 2, 28), (12, 0, 46), (34, -10, 42)], 6), 1.2, "steel", 8)
    k.torus(10, 1.8, (42, -13, 38), "metal_black", (12, -14, 0), seg=32, rseg=10)
    k.cyl(9.4, 0.8, (42, -13, 38), "glass", (12, -14, 0), seg=28)
    k.torus(8.6, 0.5, (42, -13, 36.6), "lamp_bulb", (12, -14, 0), seg=28, rseg=6)


@piece()
def up_bench_2(k):
    k.move((BENCH[0], Y1, 0))
    k.box((150, 2.5, 46), (0, -4, 128), "walnut", bevel=0.8)
    for i in range(9):
        x = -60 + i * 15
        k.cyl(0.6, 5, (x, -7, 146), "steel", UP, seg=8)
        ln = (16, 19, 14, 22, 17, 20, 15, 18, 21)[i]
        k.cyl(1.0, ln * 0.45, (x, -8, 144 - ln * 0.22), ("paint_red", "ebony", "mahogany")[i % 3], seg=12, bevel=0.3)
        k.cyl(0.35, ln * 0.55, (x, -8, 144 - ln * 0.72), "steel", seg=8, r2=0.2)


@piece()
def up_bench_3(k):
    k.move((BENCH[0] + 66, Y1 - 28, 87))
    k.box((18, 24, 3), (0, 0, 1.5), "paint_cream", bevel=0.8)
    k.box((6, 6, 30), (0, 8, 18), "paint_cream", bevel=1.4)
    k.box((14, 15, 1.4), (0, -2, 11), "metal_black", bevel=0.3)
    k.cyl(2.6, 18, (0, -1, 28), "chrome", (-22, 0, 0), seg=20, bevel=0.4)
    k.cyl(2.0, 6, (0, -5.4, 38.5), "metal_black", (-22, 0, 0), seg=18, bevel=0.4)
    for a in (-22, 8):
        k.cyl(1.2, 6, (0, 0.6, 16), "chrome", (a, 0, 0), seg=14, bevel=0.2)
    for s in (-1, 1):
        k.cyl(2.6, 2, (s * 4.6, 8, 12), "metal_black", (0, 90, 0), seg=18, bevel=0.3)


@piece()
def up_bench_4(k):
    k.move((BENCH[0], Y1 - 12, 87))
    k.box((64, 20, 30), (0, 0, 15.5), "metal_black", bevel=0.8)
    for r in range(4):
        for c in range(4):
            k.box((14.6, 1.6, 6), (-22.8 + c * 15.2, -10, 5 + r * 7), "plastic_dark" if (r + c) % 3 else "paint_teal", bevel=0.4, seg=1)
            k.box((5, 1, 1), (-22.8 + c * 15.2, -11.2, 5 + r * 7), "chrome", bevel=0.2, seg=1)


@piece()
def up_bench_5(k):
    k.move((BENCH[0] + 12, Y1 - 3, 187))
    k.box((74, 5, 44), (0, 0, 0), "metal_black", bevel=1)
    k.decal("laptop_office", 70, 40, (0, -2.6, 0), UP)
    k.box((90, 12, 2), (0, -4, -30), "walnut", bevel=0.5)
    k.box((26, 10, 9), (-22, -4, -24), "alu_dark", bevel=0.8)
    for i in range(3):
        k.cyl(1.3, 1, (-30 + i * 6, -9.2, -25), "chrome", UP, seg=14, bevel=0.2)
    k.box((6, 0.4, 3), (-15, -9.1, -23), "flame")


@piece()
def tool_loupe(k):
    k.move((BENCH[0] - 24, Y1 - 48, 88), (0, 0, 24))
    k.cyl(1.8, 2.4, (0, 0, 1.8), "chrome", UP, seg=22, bevel=0.2)
    k.cyl(1.4, 2.5, (0, 0, 1.8), "glass_black", UP, seg=20)
    k.box((2.6, 1.6, 5), (4, 0, 1.2), "metal_black", (0, 90, 0), bevel=0.4)


@piece()
def tool_tester(k):
    k.move((BENCH[0] + 34, Y1 - 46, 88), (0, 0, -14))
    k.box((9, 17, 3.6), (0, 0, 1.8), "paint_red", bevel=0.8)
    k.box((6.6, 6, 0.3), (0, 4, 3.7), "glass_black", bevel=0.1, seg=1)
    k.cyl(2.4, 0.9, (0, -3, 3.9), "plastic_dark", seg=20, bevel=0.2)
    for s, m in ((-1, "paint_red"), (1, "plastic_black")):
        k.tube(smooth_curve([(s * 2, -8, 1), (s * 6, -13, 0.6), (s * 12, -10, 0.5), (s * 14, 0, 0.5)], 6), 0.3, m, 6)
        k.cyl(0.6, 9, (s * 14, 4, 0.7), m, UP, seg=10, bevel=0.2)


@piece()
def tool_gold_kit(k):
    k.move((BENCH[0] + 2, Y1 - 42, 88), (0, 0, 6))
    k.box((18, 11, 3), (0, 0, 1.5), "walnut", bevel=0.4)
    k.box((7, 4.4, 1), (-4, -7.8, 0.5), "paint_black", bevel=0.2)
    for i, m in enumerate(("paint_red", "paint_cream", "paint_blue", "gem_red")):
        k.cyl(1.4, 4.4, (-6 + i * 4, 0, 5), "glass_shelf", seg=14, bevel=0.2)
        k.cyl(1.0, 1.6, (-6 + i * 4, 0, 8), m, seg=14, bevel=0.2)


@piece()
def tool_uv_lamp(k):
    k.move((BENCH[0] - 52, Y1 - 46, 88), (0, 0, -30))
    k.cyl(1.7, 11, (0, 0, 1.8), "metal_black", (0, 90, 0), seg=18, bevel=0.3)
    k.cyl(2.4, 4, (7, 0, 1.8), "metal_black", (0, 90, 0), seg=20, bevel=0.3)
    k.cyl(2.0, 0.3, (9.1, 0, 1.8), "uv_glow", (0, 90, 0), seg=20)


OFFICE = (245, Y1, 0)


@piece()
def office(k):
    k.move(OFFICE)
    k.box((150, 70, 5), (0, -37, 74), "mahogany", bevel=1.4)
    k.box((120, 48, 0.8), (0, -40, 76.8), "leather_green", bevel=0.2, seg=1)
    for x in (-54, 54):
        k.box((38, 60, 71), (x, -36, 36), "mahogany", bevel=0.8)
        for z in (58, 36, 14):
            k.box((32, 2, 18), (x, -66.5, z), "walnut", bevel=0.8)
            k.box((9, 1.4, 1.6), (x, -68.4, z), "brass_bright", bevel=0.4, seg=1)
    # captain's chair
    k.move((OFFICE[0], Y1 - 112, 0), (0, 0, 200))
    k.cyl(24, 8, (0, 0, 48), "leather_brown", seg=28, bevel=3)
    arc = [(27 * math.cos(math.radians(a)), 27 * math.sin(math.radians(a)), 74) for a in np.linspace(-20, 200, 18)]
    k.tube(arc, 3.2, "leather_brown", 12)
    for a in np.linspace(-10, 190, 9):
        c, s = math.cos(math.radians(a)), math.sin(math.radians(a))
        k.tube([(22 * c, 22 * s, 50), (27 * c, 27 * s, 73)], 1, "mahogany", 8)
    k.cyl(3, 34, (0, 0, 28), "iron_black", seg=14)
    for i in range(4):
        a = math.pi / 2 * i + 0.6
        k.tube([(0, 0, 14), (26 * math.cos(a), 26 * math.sin(a), 4)], [3, 2], "mahogany", 8)
    # safe
    k.move((X1 - 34, Y1 - 150, 0), (0, 0, -90))
    k.box((62, 56, 86), (0, -4, 46), "paint_green", bevel=2.5)
    k.box((52, 4, 74), (0, -33, 46), "paint_green", bevel=1.2)
    k.torus(10, 1.0, (0, -39, 50), "brass_bright", UP, seg=28, rseg=8)
    for a in (0, 60, 120):
        k.box((20, 1.4, 1.4), (0, -39, 50), "brass_bright", (0, a, 0), bevel=0.3, seg=1)
    k.cyl(4, 4, (0, -37, 72), "chrome", UP, seg=26, bevel=0.5)
    for z in (22, 70):
        k.cyl(1.8, 14, (28, -33, z), "steel", seg=12, bevel=0.3)


@piece()
def up_market_guide_1(k):
    k.move((OFFICE[0] - 58, Y1 - 24, 76.6))
    x = 0
    for w, h, m in ((3, 23, "leather_brown"), (4, 26, "paint_red"), (3, 21, "paint_blue"), (5, 25, "leather_green"), (3, 24, "leather_black")):
        k.box((w, 17, h), (x + w / 2, 0, h / 2), m, bevel=0.5, seg=1)
        k.box((w - 1, 15.6, h - 1.4), (x + w / 2, -1.2, h / 2), "paper")
        x += w + 0.2


@piece()
def up_market_guide_2(k):
    k.move((OFFICE[0] - 26, Y1, 172))
    k.box((92, 3, 66), (0, -1.5, 0), "walnut", bevel=0.8)
    k.box((86, 1, 60), (0, -3, 0), "cardboard")
    r = np.random.default_rng(4)
    for i in range(9):
        k.box((14, 0.2, 18), (-32 + (i % 5) * 16 + r.uniform(-2, 2), -3.7, 14 - (i // 5) * 26 + r.uniform(-3, 3)), "paper", (0, r.uniform(-8, 8), 0))
    for i in range(9):
        k.sphere(0.9, (-32 + (i % 5) * 16, -4.2, 21 - (i // 5) * 26), "paint_red", seg=8, rings=6)


@piece()
def up_market_guide_3(k):
    k.move((OFFICE[0] - 4, Y1 - 26, 76.6), (0, 0, 8))
    k.prism(rounded(22, 16, 3, 4), 1.2, (0, 0, 0.6), "alu_silver", bevel=0.3)
    k.box((4, 2.4, 16), (0, 4, 9), "alu_silver", bevel=0.5)
    k.box((54, 3, 33), (0, 1.5, 31), "metal_black", bevel=0.8)
    k.decal("laptop_office", 51, 30, (0, -0.06, 31), UP)
    k.box((44, 14, 1.8), (0, -22, 1), "plastic_dark", bevel=0.5)
    k.decal("keyboard", 42, 12.4, (0, -22, 1.95))


@piece()
def up_market_guide_4(k):
    k.move((OFFICE[0] + 52, Y1 - 28, 76.6), (0, 0, -16))
    k.prism(rounded(18, 14, 3, 4), 1.2, (0, 0, 0.6), "alu_silver", bevel=0.3)
    k.box((4, 2.4, 16), (0, 4, 9), "alu_silver", bevel=0.5)
    k.box((33, 3, 52), (0, 1.5, 36), "metal_black", bevel=0.8)
    k.decal("phone_b", 30, 49, (0, -0.06, 36), UP)


@piece()
def up_market_guide_5(k):
    k.move((OFFICE[0] + 60, Y1 - 3, 228))
    k.box((112, 6, 62), (-20, 0, 0), "metal_black", bevel=1.2)
    k.decal("laptop_office", 107, 57, (-20, -3.1, 0), UP)


# ------------------------------------------------------------------ lounge


@piece()
def up_lounge_1(k):
    for y in (-290, -225):
        k.move((X1 - 42, y, 0), (0, 0, -90))
        k.box((52, 50, 10), (0, 0, 43), "leather_brown", bevel=3)
        k.box((52, 9, 46), (0, 24, 68), "leather_brown", (-9, 0, 0), bevel=3)
        for x in (-23, 23):
            for yy in (-20, 22):
                k.tube([(x, yy, 38), (x * 1.08, yy * 1.08, 0)], [2, 1.4], "walnut", 8)
            k.box((5, 46, 4), (x * 1.12, -1, 62), "walnut", bevel=1.2)
            k.box((4, 4, 20), (x * 1.12, -20, 52), "walnut", bevel=0.8)


@piece()
def up_lounge_2(k):
    k.move((262, Y0 + 30, 0), (0, 0, 180))
    k.box((74, 44, 82), (0, 0, 41), "mahogany", bevel=1)
    k.box((78, 48, 4), (0, 0, 84), "walnut", bevel=1)
    for x in (-18, 18):
        k.box((32, 2, 62), (x, -22.6, 42), "walnut", bevel=1)
    k.box((26, 30, 34), (-14, 2, 103), "metal_black", bevel=2)
    k.box((22, 6, 9), (-14, -13, 114), "chrome", bevel=1.4)
    k.cyl(1.2, 5, (-14, -13, 107), "chrome", seg=12)
    k.box((20, 14, 1.4), (-14, -14, 87.4), "steel", bevel=0.4)
    k.lathe([(0, 0), (2.4, 0), (3.6, 5), (3.7, 6), (3.3, 6), (2.2, 1), (0, 0.8)], (-14, -14, 88.2), "porcelain", seg=20)
    for i in range(3):
        k.lathe([(0, 0), (2.4, 0), (3.6, 5), (3.7, 6), (3.3, 6), (2.2, 1), (0, 0.8)], (18 + (i % 2) * 9, -4 + i * 7, 86), "porcelain", seg=18)
    k.lathe([(0, 0), (5, 0), (5.4, 10), (4, 13), (0, 14)], (27, -14, 86), "copper", seg=22)


@piece()
def up_lounge_3(k):
    k.box((230, 150, 1.4), (100, -190, 0.7), "rug_flat", bevel=0.3, seg=1)
    k.move((X1 - 40, -170, 0))
    k.lathe([(0, 0), (15, 0), (19, 32), (21, 34), (21, 38), (18, 38), (17, 33), (0, 33)], mat="terracotta", seg=28)
    r = np.random.default_rng(7)
    for i in range(20):
        a, l, e = r.uniform(0, 6.28), r.uniform(50, 88), r.uniform(0.25, 0.85)
        c, s = math.cos(a), math.sin(a)
        pts = [(4 * c, 4 * s, 33), (l * e * 0.45 * c, l * e * 0.45 * s, 33 + l * 0.7), (l * e * c, l * e * s, 33 + l * (1.0 - e * 0.35))]
        k.tube(smooth_curve(pts, 5), [1.2, 5.5, 7.5, 5.5, 0.4], "leaf", shape=[(-1, 0), (0, -0.14), (1, 0), (0, 0.1)], up=(0, 0, 1) if e > 0.6 else None)


@piece()
def up_lounge_4(k):
    k.move((X1 - 34, -345 + 24, 0))
    k.cyl(15, 3, (0, 0, 1.5), "brass", seg=28, bevel=0.8)
    k.tube([(0, 0, 3), (0, 0, 158)], 1.4, "brass", 10)
    k.lathe([(16, 0), (22, -26), (21.4, -26), (15.4, 0)], (0, 0, 176), "lamp_shade", seg=32)
    k.move((X1 - 3, -255, 172), (0, 0, -90))
    k.box((74, 4, 98), (0, 0, 0), "brass", bevel=1.4)
    k.decal("poster_harbour", 66, 89, (0, -2.1, 0), UP)
    k.move((X1 - 98, -258, 0))
    k.cyl(24, 3, (0, 0, 43), "walnut", seg=36, bevel=1)
    k.lathe([(0, 0), (14, 0), (14, 2), (3, 5), (2.6, 34), (6, 42), (0, 42)], mat="walnut", seg=22)
    k.box((22, 29, 1), (4, 2, 45.2), "paint_teal", (0, 0, 20), bevel=0.2, seg=1)
    k.box((21, 28, 1), (-3, -2, 46.2), "paper", (0, 0, -12), bevel=0.2, seg=1)


# ------------------------------------------------------------------ storefront and street


@piece()
def facade(k):
    y = Y0 - 20
    for a, b in ((-420, -336), (26, 86), (204, 420)):  # painted timber piers
        k.box((b - a, 14, 262), ((a + b) / 2, y, 131), "paint_green", bevel=0.8, grain="z")
        k.box((b - a - 14 if b - a > 40 else b - a, 3, 180), ((a + b) / 2, y - 7.5, 160), "paint_green", bevel=1.4)
        k.box((b - a + 4, 20, 26), ((a + b) / 2, y - 1, 13), "paint_green", bevel=1.4)
    k.box((362, 14, 60), (-155, y, 30), "paint_green", bevel=0.8)
    for x in (-273, -155, -37):
        k.box((104, 3, 38), (x, y - 7.5, 33), "paint_green", bevel=1.6)
    k.box((364, 26, 5), (-155, y - 4, 62), "paint_green", bevel=1)
    k.box((860, 18, 60), (0, y - 2, 284), "paint_green", bevel=1.2)  # fascia
    k.box((880, 34, 8), (0, y - 8, 318), "paint_green", bevel=2)
    k.box((870, 26, 6), (0, y - 6, 252), "paint_green", bevel=1.6)
    k.decal("sign_shop", 288, 54, (-60, y - 11.2, 284), UP)
    k.box((900, 34, 330), (0, y + 8, 488), "brick")
    k.box((910, 44, 12), (0, y + 2, 330), "concrete", bevel=2)
    for x in (-270, -90, 90, 270):
        k.box((96, 6, 150), (x, y - 9, 450), "paint_cream", bevel=1.5)
        k.box((84, 2, 138), (x, y - 12, 450), "glass_black")
        k.box((4, 4, 138), (x, y - 13, 450), "paint_cream")
        k.box((84, 4, 4), (x, y - 13, 450), "paint_cream")
        k.box((112, 16, 8), (x, y - 14, 370), "concrete", bevel=1.5)
        k.box((108, 12, 16), (x, y - 12, 534), "concrete", bevel=1.5)
    k.box((910, 50, 16), (0, y + 2, 650), "concrete", bevel=3)


@piece()
def street(k):
    k.box((2600, 260, 14), (0, Y0 - 145, -8), "concrete", bevel=1.5, seg=1)
    k.box((2600, 18, 16), (0, Y0 - 284, -9), "plaster_cream", bevel=2)
    k.box((2600, 760, 4), (0, Y0 - 672, -17), "asphalt")
    for i in range(9):
        k.box((150, 12, 0.6), (-1200 + i * 300, Y0 - 672, -14.8), "paint_cream")
    k.box((2600, 260, 14), (0, Y0 - 1190, -8), "concrete")
    # neighbours beside the shop
    for s, m, up in ((-1, "plaster_cream", "paint_blue"), (1, "brick", "paint_red")):
        x = s * 735
        k.box((560, 40, 640), (x, Y0 - 6, 320), m)
        k.box((500, 10, 250), (x, Y0 - 28, 125), up, bevel=1.5)
        k.box((430, 3, 160), (x, Y0 - 34, 140), "window_warm")
        k.box((540, 30, 40), (x, Y0 - 34, 268), up, bevel=2)
        for wx in (-170, 0, 170):
            k.box((90, 5, 140), (x + wx, Y0 - 27, 440), "paint_cream", bevel=1.5)
            k.box((78, 2, 128), (x + wx, Y0 - 30, 440), "window_warm" if (wx + s) % 3 else "glass_black")
    # terrace across the road
    r = np.random.default_rng(11)
    for i in range(6):
        x, h = -1150 + i * 460, 560 + (i * 137) % 220
        k.box((456, 60, h), (x, Y0 - 1350, h / 2), ("brick", "plaster_cream", "concrete")[i % 3])
        k.box((400, 8, 220), (x, Y0 - 1318, 110), ("paint_teal", "paint_black", "paint_red", "paint_blue")[i % 4], bevel=1.5)
        k.box((330, 3, 150), (x - 20, Y0 - 1312, 120), "window_warm")
        for wz in (330, 480, 630):
            if wz > h - 80:
                continue
            for wx in (-140, 0, 140):
                k.box((80, 4, 110), (x + wx, Y0 - 1318, wz), "window_warm" if r.random() < 0.45 else "glass_black", bevel=1)
    for x in (-560, 560):  # street lamps
        k.lathe([(0, 0), (14, 0), (14, 6), (8, 12), (6, 60), (4.5, 70), (4, 330), (0, 330)], (x, Y0 - 250, 0), "iron_black", seg=16)
        k.lathe([(0, 0), (7, 0), (15, 34), (16, 36), (9, 44), (2, 52), (0, 56)], (x, Y0 - 250, 326), "lamp_shade", seg=8, angle=20)
        k.lathe([(15, 34), (18, 36), (9, 46), (2, 54), (0, 58)], (x, Y0 - 250, 326), "iron_black", seg=8, angle=20)


@piece()
def up_signage_1(k):
    k.move((-265, Y0 - 1, 178))
    k.box((66, 3, 34), (0, 0, 0), "metal_black", bevel=1)
    k.decal("sign_open", 62, 31, (0, -1.6, 0), UP)
    k.decal("sign_open", 62, 31, (0, 1.6, 0), (90, 0, 180))
    for x in (-26, 26):
        k.tube([(x, 0, 17), (x, 0, 72)], 0.3, "steel", 5)


@piece()
def up_signage_2(k):
    for x in (-180, -60, 60):
        k.move((x, Y0 - 30, 322))
        k.tube(smooth_curve([(0, 0, 0), (0, -8, 10), (0, -26, 8), (0, -32, 0)], 6), 1.4, "brass_bright", 8)
        k.lathe([(2, 0), (3, -3), (11, -12), (10.4, -12), (1.4, -2)], (0, -32, 0), "brass_bright", seg=22)
        k.sphere(4, (0, -32, -8), "lamp_bulb", seg=12, rings=8)


@piece()
def up_signage_3(k):
    n = 12
    for i in range(n):
        x = -155 + (i - (n - 1) / 2) * 31
        m = "awning_cream" if i % 2 else "paint_red"
        k.loft([[(x - 15.5, Y0 - 33, 250), (x + 15.5, Y0 - 33, 250), (x + 15.5, Y0 - 33, 248), (x - 15.5, Y0 - 33, 248)], [(x - 15.5, Y0 - 118, 214), (x + 15.5, Y0 - 118, 214), (x + 15.5, Y0 - 118, 212), (x - 15.5, Y0 - 118, 212)]], m, angle=20)
        scallop = [(-15.5, 0), (15.5, 0)] + [(15.5 * math.cos(t), -11 - 6 * math.sin(t)) for t in np.linspace(0, math.pi, 8)]
        k.prism(scallop[::-1], 1.0, (x, Y0 - 118, 213), m, UP)
    for x in (-341, 31):
        k.tube([(x, Y0 - 30, 206), (x, Y0 - 117, 212)], 1.2, "metal_black", 8)


@piece()
def up_signage_4(k):
    x = 330
    k.tube([(x, Y0 - 26, 372), (x, Y0 - 118, 372)], 2.2, "iron_black", 10)
    k.tube(smooth_curve([(x, Y0 - 28, 330), (x, Y0 - 52, 340), (x, Y0 - 70, 368)], 6), 1.4, "iron_black", 8)
    for dy, z in ((-88, 336), (-62, 336), (-75, 312)):
        k.sphere(12.5, (x, Y0 + dy, z), "brass_bright", seg=24, rings=14)
        k.tube([(x, Y0 + dy, z + 12), (x, Y0 + dy, 371)], 0.7, "iron_black", 6)


@piece()
def up_signage_5(k):
    y = Y0 - 34
    pts = [(-430, 254), (430, 254), (430, 314), (-430, 314)]
    ln = [math.dist(pts[i], pts[(i + 1) % 4]) for i in range(4)]
    for (a, b, l) in zip(pts, pts[1:] + pts[:1], ln):
        n = round(l / 21.5)
        for i in range(n):
            t = i / n
            k.sphere(2.2, (a[0] + (b[0] - a[0]) * t, y, a[1] + (b[1] - a[1]) * t), "lamp_bulb", seg=8, rings=6)
    k.tube([(x, y + 2, z) for x, z in pts], 1.0, "brass_bright", 6, closed=True)


# ------------------------------------------------------------------ storage room


SX, SY = -5, 520  # centre of the storage room


@piece()
def storage_room(k):
    k.box((420, 330, 6), (SX, SY, -3), "concrete")
    k.box((420, 330, 6), (SX, SY, 273), "plaster_white")
    k.box((4, 330, 270), (SX - 212, SY, 135), "brick")
    k.box((4, 330, 270), (SX + 212, SY, 135), "brick")
    k.box((420, 4, 270), (SX, SY + 167, 135), "brick")
    k.box((420, 4, 270), (SX, SY - 163, 135), "plaster_cream")
    k.cyl(1, 40, (SX, SY - 20, 250), "metal_black", seg=8)
    k.lathe([(2.5, 20), (4, 16), (20, 2), (20, 0), (19, 0), (3, 14)], (SX, SY - 20, 216), "metal_black", seg=26)
    k.sphere(5, (SX, SY - 20, 222), "lamp_bulb", seg=14, rings=8)
    k.box((70, 46, 4), (SX + 60, SY - 60, 70), "spruce", bevel=0.6)
    for x in (-30, 30):
        for y in (-18, 18):
            k.box((5, 5, 68), (SX + 60 + x, SY - 60 + y, 34), "spruce", grain="z")
    k.box((20, 26, 10), (SX + 66, SY - 60, 77), "cardboard", (0, 0, 20))
    k.box((12, 8, 5), (SX + 42, SY - 68, 74.5), "paint_red", (0, 0, -20), bevel=0.8)


def rack(k, slots):
    w, d = 118, 48
    for x in (-w / 2, w / 2):
        for y in (0, -d):
            k.box((4, 4, 204), (x, y, 102), "metal_black", grain="z")
    levels = (22, 68, 114, 160)
    for z in levels:
        k.box((w + 4, d + 4, 3), (0, -d / 2, z), "steel")
    for s in range(slots):
        STORE.append(dict(at=local(k, -40 + (s % 3) * 40, -d / 2, levels[(s // 3) % 4] + 1.5), size=[36, 40, 40]))


RACKS = [((SX - 65, SY + 160, 0), 0, 8), ((SX + 65, SY + 160, 0), 0, 4), ((SX - 206, SY + 60, 0), 90, 4), ((SX + 206, SY + 60, 0), -90, 6), ((SX - 206, SY - 70, 0), 90, 6), ((SX + 206, SY - 70, 0), -90, 8), ((SX - 64, SY - 155, 0), 180, 12)]
for _i, (_at, _yaw, _n) in enumerate(RACKS):
    def _rack(k, at=_at, yaw=_yaw, n=_n):
        k.move(at, (0, 0, yaw))
        rack(k, n)

    SETS[f"up_storage_{_i}"] = (_rack, None)


# ------------------------------------------------------------------ loose props placed by the game


def props():
    """Display stands and boxes, each centred on its own origin."""
    out = {}

    def add(name):
        def deco(f):
            k = Kit(name)
            f(k)
            out[name] = k.join()
            return f

        return deco

    @add("stand_easel")
    def _(k):
        for x in (-2.6, 2.6):
            k.tube([(x, -2.6, 1.8), (x, -2.4, 0.4), (x, 1.0, 0.4), (x * 0.8, 2.6, 7.5)], 0.28, "brass_bright", 8)
        k.tube([(-2.6, 0.9, 0.4), (2.6, 0.9, 0.4)], 0.28, "brass_bright", 8)
        k.tube([(0, 1, 0.4), (0, 5.5, 0.4)], 0.28, "brass_bright", 8)

    @add("stand_ringbox")
    def _(k):
        k.prism(rounded(5.4, 5.4, 0.8, 4), 2.0, (0, 0, 1.0), "leather_black", bevel=0.35)
        k.prism(rounded(4.8, 4.8, 0.6, 4), 0.4, (0, 0, 2.1), "velvet_red", bevel=0.15)
        for s in (-1, 1):
            k.cyl(0.75, 4.4, (0, s * 0.85, 2.2), "velvet_red", (0, 90, 0), seg=14, bevel=0.3)
        k.move((0, 2.7, 2.1), (-20, 0, 0))
        k.prism(rounded(5.4, 5.2, 0.8, 4), 1.2, (0, 0.4, 2.7), "leather_black", UP, bevel=0.35)
        k.prism(rounded(4.6, 4.4, 0.6, 4), 0.2, (0, -0.3, 2.7), "ivory", UP, bevel=0.05)

    @add("stand_pad")
    def _(k):
        k.box((21, 25, 2), (0, 0, 1), "leather_black", bevel=0.5)
        k.box((19.6, 23.6, 0.6), (0, 0, 2.2), "velvet_red", bevel=0.2)

    @add("stand_cushion")
    def _(k):
        k.lathe([(0, -2.2), (1.9, -2.2), (2.3, -1.6), (2.45, 0), (2.3, 1.6), (1.9, 2.2), (0, 2.2)], (0, 0, 2.9), "velvet_red", (0, 90, 0), seg=28)

    @add("stand_coin")
    def _(k):
        k.box((5, 3.4, 0.8), (0, 0, 0.4), "ebony", bevel=0.2)
        for x in (-1.2, 1.2):
            k.tube([(x, -1.1, 1.5), (x, -0.9, 0.8), (x * 0.9, 0.9, 0.9), (x * 0.7, 1.4, 3.4)], 0.13, "brass_bright", 6)

    @add("stand_neck")
    def _(k):
        k.box((26, 20, 2), (0, 0, 1), "walnut", bevel=0.6)
        k.tube([(0, 6, 2), (0, 8, 36), (0, 6.5, 62)], 1.0, "metal_black", 8)
        for s in (-1, 1):
            k.tube(smooth_curve([(0, 7, 30), (s * 9, 2, 20), (s * 9, -7, 13), (s * 9, -8, 16)], 4), 0.8, "metal_black", 8)

    @add("stand_horn")
    def _(k):
        k.box((34, 13, 1.6), (0, 0, 0.8), "walnut", bevel=0.5)
        for x in (-11, 11):
            k.tube(smooth_curve([(x, -2.6, 9.6), (x, -1.6, 7.0), (x, 0, 6.4), (x, 1.6, 7.0), (x, 2.6, 9.6)], 4), 0.4, "brass_bright", 8)
            k.cyl(0.45, 5, (x, 0, 4), "brass_bright", seg=10)

    @add("storage_box")
    def _(k):
        k.box((33, 33, 25), (0, 0, 12.5), "cardboard", bevel=0.4, seg=1)
        k.box((33.3, 5, 0.2), (0, 0, 25.05), "plastic_grey")
        k.box((0.2, 5, 8), (16.65, 0, 21), "plastic_grey")
        k.box((0.2, 5, 8), (-16.65, 0, 21), "plastic_grey")
        k.decal("serial", 11, 4.4, (-6, -16.6, 16), UP)

    @add("price_tag")
    def _(k):
        k.box((4.6, 0.25, 3.2), (0, 0, 1.6), "paper", (-14, 0, 0), bevel=0.05, seg=1)
        k.decal("price", 4.2, 2.8, (0, -0.16, 1.6), (76, 0, 0))

    @add("cash_bundle")
    def _(k):
        r = np.random.default_rng(3)
        for i in range(6):
            k.box((15, 6.6, 0.35), (r.uniform(-0.3, 0.3), r.uniform(-0.2, 0.2), 0.18 + i * 0.36), "banknote", (0, 0, r.uniform(-3, 3)))
        k.box((2.6, 7.1, 2.4), (0, 0, 1.15), "paper", bevel=0.1, seg=1)

    return out


# ------------------------------------------------------------------ cameras, lights, waypoints


# How each kind of product rests on its display stand. Centimetres in the stand's own frame. `size` says what the stand scales with.
STANDS = {
    "easel": dict(prop="stand_easel", at=(0, -1.6, 0.5), size="width", scale=1.0),
    "pad": dict(prop="stand_pad", at=(0, 12.5, 2.5), size="pad", scale=1.0),
    "ringbox": dict(prop="stand_ringbox", at=(0, 0, 1.4), size="item", scale=1.0),
    "cushion": dict(prop="stand_cushion", at=(0, 0, 0), size="loop", scale=1.0),
    "coinstand": dict(prop="stand_coin", at=(0, -0.9, 0.85), size="item", scale=1.0),
    "guitar": dict(prop="stand_neck", at=(0, -6.5, 13.5), size="fixed", scale=1.0),
    "violin": dict(prop="stand_neck", at=(0, -6.5, 13.5), size="fixed", scale=0.62),
    "horn": dict(prop="stand_horn", at=(0, 0, 6.0), size="fixed", scale=1.0),
}


def arrange(size, shelf, stand, tilt, yaw, slot):
    """Where a product and its stand go inside a display slot (metres). ShopWorld.Arrange in the game does the same sums."""
    from mathutils import Matrix, Vector

    w, l, h = size
    sw, sh, sd = slot
    t = math.radians(tilt)
    lift = STANDS[stand]["at"][2] / 100 * STANDS[stand]["scale"] if stand in STANDS and STANDS[stand]["size"] == "fixed" else 0
    tall, deep = (l * math.sin(t) + h * math.cos(t), l * math.cos(t) + h * math.sin(t)) if tilt else (h, l)
    fit = min(shelf, sw / w, (sh - lift) / tall, sd / deep if not tilt else shelf)
    base = kit.rot((tilt, 0, 0))
    spin, grow = kit.rot((0, 0, yaw)), Matrix.Scale(fit, 4)
    along = Matrix.Translation((0, l * fit / 2 if tilt else 0, 0))
    if stand not in STANDS:
        return base @ along @ spin @ grow, None, fit
    s = STANDS[stand]
    at = Vector(s["at"]) / 100
    if s["size"] == "pad":
        k = max(w * fit / 0.19, l * fit / 0.23)
        return base @ Matrix.Translation(at * k) @ grow, base @ Matrix.Translation((0, at.y * k, 0)) @ Matrix.Scale(k, 4), fit
    if s["size"] == "loop":
        return base @ along @ grow, base @ along @ Matrix.Translation((0, 0, h * fit / 2 - 0.029 * fit)) @ grow, fit
    k = fit if s["size"] == "item" else max(1, min(2, w * fit / 0.09)) if s["size"] == "width" else s["scale"]
    return Matrix.Translation(at * k) @ base @ along @ spin @ grow, Matrix.Scale(k, 4), fit


def cam(at, look, fov, p_at=None, p_look=None, p_fov=None):
    """Landscape pose, then the portrait pose (its own framing, not a crop). FOV is vertical, in degrees, and applies to the part
    of the screen that no panel covers: the camera's projection is shifted so that part is always what these numbers describe."""
    return dict(landscape=dict(at=at, look=look, fov=fov), portrait=dict(at=p_at or at, look=p_look or look, fov=p_fov or fov))


CAMS = {
    "counter": cam((38, 292, 176), (-14, -40, 112), 46, (14, 316, 182), (0, -30, 104), 62),
    # Head and counter item both have to fit: from 2 degrees above the camera to 21 below.
    "negotiation": cam((26, 260, 166), (0, 24, 126.5), 28),
    "inspection": cam((0, 214, 152), (0, 92, 142), 31),
    "display_left": cam((120, -62, 158), (-400, -62, 118), 44, (270, -62, 165), (-400, -62, 112), 63),
    "display_right": cam((-150, -20, 158), (400, -20, 112), 44, (-230, -20, 165), (400, -12, 108), 58),
    "overview": cam((268, -326, 262), (-70, 130, 78), 58, (236, -330, 268), (-40, 200, 74), 74),
    "bench": cam((-255, 168, 178), (-255, 345, 108), 50, (-255, 128, 186), (-255, 345, 112), 60),
    "office": cam((206, 128, 186), (236, 345, 82), 56, (236, 96, 192), (250, 345, 92), 62),
    "storage": cam((60, 372, 178), (-40, 640, 92), 66, (18, 372, 176), (-74, 640, 84), 78),
    "street": cam((150, -1130, 156), (-34, -350, 196), 34, (-60, -1230, 160), (-60, -350, 236), 52),
}

LIGHTS = [
    *[dict(name=f"pendant_{i}", type="point", at=(x, y, 230), color="#ffd6a0", watts=75, range=5.5, mode="baked") for i, (x, y) in enumerate(LAMPS)],
    dict(name="key", type="spot", at=(70, 190, 292), look=(-8, 20, 110), color="#ffe2bd", watts=130, range=5.0, angle=78, mode="realtime"),
    dict(name="banker", type="point", at=(104, 106, 126), color="#ffdca8", watts=12, range=1.6, mode="baked"),
    dict(name="cab_left", type="point", at=(-368, -60, 172), color="#fff0d8", watts=9, range=1.6, mode="baked"),
    dict(name="cab_right_a", type="point", at=(368, 62, 172), color="#fff0d8", watts=9, range=1.6, mode="baked"),
    dict(name="cab_right_b", type="point", at=(368, -82, 172), color="#fff0d8", watts=9, range=1.6, mode="baked"),
    dict(name="window", type="point", at=(-155, -322, 214), color="#ffd9a6", watts=26, range=3.0, mode="baked"),
    dict(name="storage", type="point", at=(SX, SY - 20, 205), color="#ffe4bf", watts=80, range=5.0, mode="baked"),
    dict(name="street_l", type="point", at=(-560, -600, 345), color="#ffc37a", watts=260, range=9, mode="baked"),
    dict(name="street_r", type="point", at=(560, -600, 345), color="#ffc37a", watts=260, range=9, mode="baked"),
    dict(name="fascia", type="spot", at=(-60, -480, 330), look=(-60, -372, 278), color="#ffe0ac", watts=60, range=3.5, angle=125, mode="baked"),
]

POINTS = {
    "spawn_left": (-900, -480, 0), "spawn_right": (900, -480, 0), "pavement": (145, -470, 0), "door_out": (145, -405, 0), "door_in": (145, -300, 0), "aisle": (95, -150, 0),
    "customer": (0, 24, 0), "browse_left": (-260, -60, 0), "browse_right": (260, -20, 0), "seat": (300, -225, 0), "item": (0, 92, 100.8), "item_customer": (0, 40, 108),
}

# Where goods stand while they are cleaned or repaired, in the order of use: behind the tools on the workbench.
BENCH_SPOTS = [dict(at=(BENCH[0] + x, Y1 - 31, 87.8), size=(28, 104, 28)) for x in (17, -13, 46, -43)]
# The wallpaper of the shop in each town. Equally light, so that the baked light stays true.
WALLS = ["#35584a", "#33536b", "#6a3b39", "#75603a", "#55415f", "#343a48"]


def layout():
    u = lambda p: to_unity([c / 100 for c in p])  # noqa: E731
    lights = []
    for l in LIGHTS:
        d = dict(l, at=u(l["at"]), angle=l.get("angle", 0))
        d["look"] = u(l["look"]) if "look" in l else [0, 0, 0]
        lights.append(d)
    return dict(
        cameras=[dict(id=n, **{o: dict(position=u(c[o]["at"]), look=u(c[o]["look"]), fov=c[o]["fov"]) for o in ("landscape", "portrait")}) for n, c in CAMS.items()],
        slots=[dict(index=i, level=s["level"], position=u(s["at"]), yaw=round(-s["yaw"], 1), size=[c / 100 for c in s["size"]]) for i, s in enumerate(SLOTS)],
        bench=[dict(index=100 + i, level=0, position=u(s["at"]), yaw=0, size=[c / 100 for c in s["size"]]) for i, s in enumerate(BENCH_SPOTS)],
        walls=WALLS,
        storage=[dict(position=u(s["at"])) for s in STORE],
        lights=lights,
        points=[dict(id=n, position=u(p)) for n, p in POINTS.items()],
        stands={n: dict(prop=s["prop"], at=u(s["at"]), size=s["size"], scale=s["scale"]) for n, s in STANDS.items()},
    )


def build_all(only=None):
    SLOTS.clear()
    STORE.clear()
    objs = {}
    for name, (f, pivot) in SETS.items():
        if only and name not in only:
            continue
        k = Kit(name)
        f(k)
        objs[name] = k.join(ground=False, pivot=pivot)
    SLOTS.sort(key=lambda s: s["level"])
    return objs


def preview(camera, orient, path, samples=16, height=340, stock=True, width=None, frame=(0, 0, 1, 1), before=None, on_counter="camera_rangefinder"):
    from mathutils import Vector

    kit.reset()
    objs = build_all()
    if camera != "storage":
        for n, o in objs.items():
            if n.startswith("up_storage") or n == "storage_room":
                o.hide_render = True
    sc = bpy.context.scene
    if stock:
        names = ["camera_digital", "laptop_office", "phone_flagship", "watch_diver", "guitar_acoustic", "guitar_electric", "oil_lamp", "toy_robot", "camera_rangefinder", "vase_porcelain", "gramophone", "mantel_clock", "headphones_studio", "tablet_slate", "trumpet", "coin_gold_sovereign", "typewriter", "compass_brass", "violin", "candlestick_brass", "handheld_console", "ring_diamond", "necklace_pearl", "model_car"]
        import mathutils

        stands = props()
        for o in stands.values():
            o.location = (0, 0, -50)
        for s, n in zip(SLOTS, names):
            k = Kit(n)
            products.P[n]["build"](k)
            o = k.join()
            item, stand, _ = arrange(k.size, products.shelf_scale(k.size), products.P[n]["stand"], products.P[n]["tilt"], products.P[n]["yaw"], [c / 100 for c in s["size"]])
            place = mathutils.Matrix.Translation(Vector(s["at"]) / 100) @ kit.rot((0, 0, s["yaw"]))
            o.matrix_world = place @ item
            if stand:
                st = stands[STANDS[products.P[n]["stand"]]["prop"]].copy()
                sc.collection.objects.link(st)
                st.matrix_world = place @ stand
        k = Kit("counter_item")
        products.P[on_counter]["build"](k)
        o = k.join()
        o.location = Vector(POINTS["item"]) / 100
        o.rotation_euler = (0, 0, math.radians(200))
    # Items that are above the light list
    sc.render.engine = "CYCLES"
    sc.cycles.samples, sc.cycles.use_denoising, sc.cycles.max_bounces = samples, True, 6
    sc.cycles.transparent_max_bounces = 12
    sc.render.resolution_y = height
    sc.render.resolution_x = width or round(height * (2.0 if orient == "landscape" else 0.47))
    sc.view_settings.view_transform = "AgX"
    sc.view_settings.look = "AgX - Medium High Contrast"
    sc.view_settings.exposure = 0.9
    w = bpy.data.worlds.new("w")
    sc.world = w
    w.use_nodes = True
    w.node_tree.nodes["Background"].inputs[0].default_value = (0.09, 0.14, 0.27, 1)
    w.node_tree.nodes["Background"].inputs[1].default_value = 0.9
    for l in LIGHTS:
        d = bpy.data.lights.new(l["name"], "SPOT" if l["type"] == "spot" else "POINT")
        d.energy, d.shadow_soft_size = l["watts"], 0.12
        d.color = [(int(l["color"][i : i + 2], 16) / 255) ** 2.2 for i in (1, 3, 5)]
        o = bpy.data.objects.new(l["name"], d)
        o.location = Vector(l["at"]) / 100
        if l["type"] == "spot":
            d.spot_size, d.spot_blend = math.radians(l["angle"]), 0.6
            o.rotation_euler = (Vector(l["look"]) - Vector(l["at"])).to_track_quat("-Z", "Y").to_euler()
        sc.collection.objects.link(o)
    if before:
        before()
    c = CAMS[camera][orient]
    cd = bpy.data.cameras.new("c")
    x0, y0, x1, y1 = frame
    aspect = sc.render.resolution_x / sc.render.resolution_y
    half = math.tan(math.radians(c["fov"]) / 2) / (y1 - y0)
    if camera in ("negotiation", "inspection"):
        half *= max(1, 1.2 / (aspect * (x1 - x0) / (y1 - y0)))
    c = dict(c, fov=math.degrees(2 * math.atan(half)))
    # with a vertical sensor fit Blender measures both shifts in image heights
    cd.shift_x, cd.shift_y = -((x0 + x1) / 2 - 0.5) * aspect, (y0 + y1) / 2 - 0.5
    cd.sensor_fit, cd.angle = "VERTICAL", math.radians(c["fov"])
    co = bpy.data.objects.new("c", cd)
    co.location = Vector(c["at"]) / 100
    co.rotation_euler = (Vector(c["look"]) - Vector(c["at"])).to_track_quat("-Z", "Y").to_euler()
    sc.collection.objects.link(co)
    sc.camera = co
    sc.render.filepath = str(path)
    bpy.ops.render.render(write_still=True)


if __name__ == "__main__":
    if len(sys.argv) > 1 and sys.argv[1] == "preview":
        out = BUILD / "shop"
        out.mkdir(parents=True, exist_ok=True)
        for spec in sys.argv[2:]:
            c, o = spec.split(":")
            preview(c, o, out / f"{c}_{o}.png")
    else:
        kit.reset()
        objs = build_all()
        assert len(SLOTS) == 24 and len(STORE) == 48, (len(SLOTS), len(STORE))
        total = 0
        for n, o in objs.items():
            t = triangles(o)
            total += t
            print(f"{n:22} {t:6} mats {len(o.data.materials)}")
        print("total", total)
        import bake  # here, because bake imports this file

        bake.unwrap(objs)
        export_fbx(list(objs.values()), ART / "Models" / "Shop" / "shop.fbx")
        kit.reset()
        p = props()
        export_fbx(list(p.values()), ART / "Models" / "Shop" / "props.fbx")
        (ART / "Data" / "shop_layout.json").write_text(json.dumps(layout(), indent=1) + "\n")
