"""All 47 products, modelled from scratch. Flat things lie on the table facing up with their top towards +Y;
upright things stand facing -Y. Every builder also marks where each expert check looks."""

import json
import math
import sys
from concurrent.futures import ProcessPoolExecutor

import numpy as np

import kit
from common import ART, BUILD
from kit import Kit, circle, export_fbx, rounded, smooth_curve, to_unity, triangles

import bpy  # noqa: E402

UP = (90, 0, 0)  # local x/y/z become right/up/towards the viewer
P = {}


def product(stand="none", tilt=0, yaw=0):
    def deco(f):
        P[f.__name__] = dict(build=f, stand=stand, tilt=tilt, yaw=yaw)
        return f

    return deco


# ------------------------------------------------------------------ electronics


def slab(k, w, h, d, r, body, screen, inset=0.35, back="plastic_black"):
    k.prism(rounded(w, h, r, 6), d, mat=body, bevel=min(0.16, d * 0.3), seg=3)
    k.prism(rounded(w - 0.12, h - 0.12, r - 0.05, 6), 0.05, (0, 0, d / 2 + 0.005), "glass_black", bevel=0.02)
    k.decal(screen, w - inset * 2, h - inset * 2, (0, 0, d / 2 + 0.036), round_=max(0.1, r - inset))
    k.prism(rounded(w - 0.12, h - 0.12, r - 0.05, 6), 0.05, (0, 0, -d / 2 - 0.005), back, bevel=0.02)
    k.spot("screen", (w * 0.15, h * 0.18, d / 2))


def lens(k, x, y, z, rad, depth=0.18, ring="alu_dark"):
    k.cyl(rad, depth, (x, y, z), ring, seg=24, bevel=0.04)
    k.cyl(rad * 0.78, 0.03, (x, y, z + math.copysign(depth / 2, z)), "glass_black", seg=24)
    k.sphere(rad * 0.4, (x, y, z + math.copysign(depth / 2, z)), "glass_black", scale=(1, 1, 0.18), seg=16, rings=6)


@product("easel", 68)
def phone_basic(k):
    slab(k, 7.0, 14.4, 0.9, 1.0, "plastic_dark", "phone_a", 0.5, "plastic_dark")
    lens(k, 0, 5.2, -0.5, 0.55)
    k.cyl(0.22, 0.05, (1.2, 5.2, -0.48), "ivory", seg=16)
    k.box((0.12, 1.1, 0.25), (3.52, 2.4, 0), "plastic_black", bevel=0.03)
    k.box((0.12, 2.2, 0.25), (3.52, 4.6, 0), "plastic_black", bevel=0.03)
    k.prism(rounded(0.9, 0.3, 0.14, 4), 0.1, (0, -7.18, 0), "metal_black", UP)
    k.box((1.2, 0.05, 0.08), (0, 6.75, 0.48), "plastic_black")
    k.decal("serial", 2.4, 0.95, (0, -5.6, -0.49), (0, 180, 0))
    k.spot("battery", (0, -1, -0.5))
    k.spot("serial", (0, -5.6, -0.5))


@product("easel", 68)
def phone_flagship(k):
    slab(k, 7.3, 15.8, 0.8, 1.15, "steel", "phone_b", 0.2, "paint_blue")
    k.prism(rounded(3.4, 3.6, 0.8, 5), 0.18, (-1.6, 5.7, -0.5), "paint_blue", bevel=0.05)
    for x, y in ((-2.3, 6.4), (-2.3, 5.0), (-0.9, 5.7)):
        lens(k, x, y, -0.62, 0.62, 0.2, "chrome")
    k.cyl(0.2, 0.05, (-0.8, 6.8, -0.6), "ivory", seg=16)
    k.cyl(0.18, 0.02, (0, 7.45, 0.45), "glass_black", seg=16)
    for y, h in ((3.2, 1.6), ):
        k.box((0.1, h, 0.3), (3.67, y, 0), "steel", bevel=0.04)
    for y in (4.4, 2.6):
        k.box((0.1, 1.1, 0.3), (-3.67, y, 0), "steel", bevel=0.04)
    k.prism(rounded(0.9, 0.3, 0.14, 4), 0.1, (0, -7.88, 0), "metal_black", UP)
    for i in range(5):
        for s in (-1, 1):
            k.cyl(0.07, 0.06, (s * (1.0 + i * 0.28), -7.9, 0), "metal_black", UP, seg=8)
    k.decal("serial", 2.0, 0.8, (0, -6.6, -0.45), (0, 180, 0))
    k.spot("battery", (0, -1, -0.45))
    k.spot("board", (0, -7.9, 0))
    k.spot("serial", (0, -6.6, -0.45))


@product("easel", 68)
def tablet_slate(k):
    slab(k, 24.6, 17.4, 0.75, 1.3, "alu_silver", "tablet", 0.9, "alu_silver")
    lens(k, 10.8, 7.3, -0.4, 0.5)
    k.cyl(0.14, 0.02, (0, 8.25, 0.41), "glass_black", seg=12)
    k.box((1.4, 0.1, 0.25), (9.5, 8.72, 0), "alu_silver", bevel=0.03)
    k.box((0.1, 2.4, 0.25), (12.32, 5.4, 0), "alu_silver", bevel=0.03)
    k.prism(rounded(0.9, 0.3, 0.14, 4), 0.1, (-12.3, 0, 0), "metal_black", (90, 0, 90))
    k.decal("serial", 2.6, 1.0, (0, -7.2, -0.42), (0, 180, 0))
    k.spot("battery", (0, 0, -0.4))
    k.spot("board", (-12.3, 0, 0))


def laptop(k, w, d, base, lid, screen, keys, h=1.6, glow=False):
    k.prism(rounded(w, d, 1.0, 5), h, (0, 0, h / 2), base, bevel=0.22, seg=3)
    kw = w * 0.84
    k.prism(rounded(kw + 0.6, d * 0.47, 0.4, 4), 0.06, (0, d * 0.13, h + 0.005), "plastic_black", bevel=0.02)
    k.decal(keys, kw, d * 0.44, (0, d * 0.13, h + 0.045))
    k.prism(rounded(w * 0.3, d * 0.27, 0.35, 4), 0.04, (0, -d * 0.29, h + 0.01), "plastic_dark" if glow else base, bevel=0.015)
    k.prism(rounded(1.8, 0.5, 0.2, 3), 0.05, (0, -d / 2 + 0.2, h * 0.94), "plastic_black")
    for s in (-1, 1):
        k.cyl(0.55, w * 0.12, (s * w * 0.32, d / 2 - 0.35, h + 0.15), "metal_black", (0, 90, 0), seg=16, bevel=0.06)
        k.cyl(0.8, 0.25, (s * w * 0.4, -d * 0.38, -0.08), "rubber", seg=16)
        k.cyl(0.8, 0.25, (s * w * 0.4, d * 0.38, -0.08), "rubber", seg=16)
        for i in range(2):
            k.prism(rounded(1.3, 0.55, 0.12, 3), 0.1, (s * w / 2, d * (0.1 - i * 0.12), h * 0.5), "metal_black", (90, 0, 90))
    k.box((w * 0.5, d * 0.16, 0.05), (0, d * 0.25, -0.01), "metal_black")
    k.decal("serial", 4.0, 1.6, (-w * 0.2, -d * 0.1, -0.03), (0, 180, 0))
    k.spot("board", (w / 2, d * 0.1, h * 0.5))
    k.spot("battery", (0, -d * 0.29, h))
    k.spot("serial", (-w * 0.2, -d * 0.1, 0))
    lh = d * 0.96
    k.move((0, d / 2 - 0.3, h + 0.25), (75, 0, 0))  # local y runs up the opened lid, local z faces the user
    k.prism(rounded(w, lh, 1.0, 5), 0.7, (0, lh / 2, 0), lid, bevel=0.2, seg=3)
    k.prism(rounded(w - 0.7, lh - 0.7, 0.7, 5), 0.06, (0, lh / 2, 0.35), "plastic_black", bevel=0.02)
    k.decal(screen, w - 2.0, lh - 2.6, (0, lh / 2 + 0.3, 0.385))
    k.cyl(0.14, 0.02, (0, lh - 0.65, 0.39), "glass_black", seg=10)
    k.spot("screen", (w * 0.15, lh * 0.6, 0.4))


@product("none")
def laptop_office(k):
    laptop(k, 32, 21.5, "alu_silver", "alu_silver", "laptop_office", "keyboard", 1.3)
    k.prism(rounded(4, 1.2, 0.5, 4), 0.05, (0, 10, -0.36), "chrome", bevel=0.015)


@product("none")
def laptop_gaming(k):
    laptop(k, 36, 25, "metal_black", "metal_black", "laptop_game", "keyboard_rgb", 2.2, True)
    k.prism([(-3, -2.4), (0, 2.8), (3, -2.4), (0, -0.9)], 0.06, (0, 12, -0.36), "paint_red", bevel=0.02)
    for s in (-1, 1):
        k.box((0.5, 16, 0.08), (s * 13, 12, -0.36), "paint_red", r=(0, 0, s * 9), bevel=0.02)
    k.move()
    for s in (-1, 1):
        for i in range(8):
            k.box((0.35, 0.5, 1.2), (s * (8 + i * 0.95), 12.45, 1.1), "plastic_black")


@product("easel", 62)
def handheld_console(k):
    k.prism(rounded(16.5, 9.2, 0.9, 5), 1.3, mat="plastic_dark", bevel=0.25, seg=3)
    for s, m in ((-1, "paint_blue"), (1, "paint_red")):
        out = [(0, -5.0), (2.2, -5.0), (4.3, -3.4), (4.7, 0), (4.3, 3.4), (2.2, 5.0), (0, 5.0)]
        poly = [(x * s, y) for x, y in out]
        k.prism(poly if s > 0 else poly[::-1], 1.9, (s * 8.1, 0, 0), m, bevel=0.4, seg=3)
    k.prism(rounded(15.6, 8.8, 0.4, 4), 0.05, (0, 0, 0.66), "glass_black", bevel=0.02)
    k.decal("console", 13.8, 7.8, (0, 0, 0.695))
    for x, y in ((-10.2, 2.2), (10.2, -1.9)):
        k.cyl(1.0, 0.25, (x, y, 1.0), "plastic_black", bevel=0.08, seg=20)
        k.cyl(0.35, 0.6, (x, y, 1.3), "plastic_black", seg=14)
        k.lathe([(0, 0.05), (0.62, 0.12), (0.78, 0.02), (0.72, -0.12), (0, -0.14)], (x, y, 1.65), "rubber", seg=20)
    for dx, dy in ((0.72, 0), (-0.72, 0), (0, 0.72), (0, -0.72)):
        k.cyl(0.34, 0.25, (10.2 + dx, 1.8 + dy, 1.02), "plastic_black", bevel=0.08, seg=14)
    k.box((1.9, 0.6, 0.3), (-10.2, -1.6, 1.0), "plastic_black", bevel=0.1)
    k.box((0.6, 1.9, 0.3), (-10.2, -1.6, 1.0), "plastic_black", bevel=0.1)
    for s in (-1, 1):
        k.box((3.6, 0.7, 0.8), (s * 10, 4.7, 0), "plastic_black", bevel=0.2)
        for i in range(4):
            k.box((0.9, 0.1, 0.12), (s * 5, -3.2 + i * 0.25, -0.66), "plastic_black")
    k.prism(rounded(4.4, 1.8, 0.3, 3), 0.08, (0, 1.2, -0.66), "plastic_black", bevel=0.03)
    k.spot("screen", (2, 1, 0.7))
    k.spot("sound", (5, -2.8, -0.66))
    k.spot("board", (0, 1.2, -0.68))


@product("none", 0, -15)
def earbuds(k):
    k.prism(rounded(6.2, 2.6, 1.25, 8), 3.4, (0, 0, 1.7), "plastic_white", bevel=0.55, seg=4)
    k.prism(rounded(5.4, 1.9, 0.9, 8), 0.06, (0, 0, 3.4), "plastic_grey")
    k.cyl(0.12, 0.05, (0, -1.31, 2.0), "gem_red", UP, seg=10)
    k.move((0, 1.15, 3.35), (-68, 0, 0))
    k.prism(rounded(6.2, 2.6, 1.25, 8), 1.4, (0, -1.3, 0.75), "plastic_white", bevel=0.5, seg=4)
    k.prism(rounded(5.4, 1.9, 0.9, 8), 0.05, (0, -1.3, 0.04), "plastic_grey")
    k.move()
    for s in (-1, 1):
        x = s * 1.35
        k.sphere(0.78, (x, 0.05, 3.95), "plastic_white", (1, 0.85, 0.95), seg=18, rings=10)
        k.cyl(0.36, 0.55, (x - s * 0.62, -0.35, 4.12), "rubber", (60, 0, -s * 50), seg=14, bevel=0.12)
        k.tube([(x + s * 0.25, 0.1, 3.6), (x + s * 0.32, 0.1, 3.1), (x + s * 0.34, 0.1, 2.6)], [0.4, 0.36, 0.34], "plastic_white", 14)
        k.box((0.5, 0.08, 0.16), (x, -0.62, 4.1), "metal_black", bevel=0.02)
    k.decal("serial", 1.7, 0.7, (0, 1.31, 1.4), (90, 0, 180))
    k.prism(rounded(0.9, 0.35, 0.16, 4), 0.06, (0, 1.29, 0.6), "metal_black", UP)
    k.spot("surface", (2, -1.2, 1.5))
    k.spot("battery", (0, -1.3, 2.0))
    k.spot("serial", (0, 1.31, 1.4))


@product("none", 0, 20)
def headphones_studio(k):
    band = [(9.0 * math.cos(math.radians(a)), 0, 10 + 9.2 * math.sin(math.radians(a))) for a in np.linspace(-12, 192, 34)]
    strip = [(-1, -0.12), (1, -0.12), (1, 0.12), (-1, 0.12)]
    k.tube(band, 1.35, "steel", shape=[(x * 0.13, y) for y, x in ((-0.9, -1), (0.9, -1), (0.9, 1), (-0.9, 1))], up=(0, 1, 0))
    pad = [(8.7 * math.cos(math.radians(a)), 0, 10.1 + 8.8 * math.sin(math.radians(a))) for a in np.linspace(24, 156, 26)]
    k.tube(pad, [0.35, 0.95, 1.05, 0.95, 0.35], "leather_black", 14)
    for s in (-1, 1):
        k.move((s * 8.4, 0, 6.6), (0, s * 90, 0))  # local z points outwards from the ear
        k.lathe([(0, -1.6), (2.6, -1.6), (3.1, -1.9), (4.0, -1.9), (4.5, -1.3), (4.5, -0.6), (4.0, -0.1), (3.4, 0), (0, 0)], mat="leather_black", seg=32, squash=(1.12, 0.95))
        k.lathe([(4.1, -0.15), (4.35, 0.1), (4.3, 1.0), (3.7, 1.5), (2.6, 1.7), (2.5, 1.5), (0, 1.5)], mat="plastic_black", seg=32, squash=(1.12, 0.95))
        k.torus(2.75, 0.14, (0, 0, 1.68), "chrome", seg=32, rseg=8)
        for i in range(7):
            k.box((4.2 * math.sqrt(1 - ((i - 3) / 4.2) ** 2), 0.28, 0.16), (0, (i - 3) * 0.62, 1.55), "metal_black", bevel=0.04)
        k.move((s * 9.3, 0, 8.8))
        k.box((0.35, 2.2, 5.4), (0, 0, 1.0), "metal_black", bevel=0.12)
        k.cyl(0.32, 0.5, (0, 0, 2.7), "chrome", (0, 90, 0), seg=14, bevel=0.05)
    k.move()
    k.tube(smooth_curve([(-8.6, 0.2, 2.2), (-8.8, -0.6, 0.6), (-6, -3.6, 0.2), (0, -5.0, 0.2), (5, -4.0, 0.2), (3, -2.2, 0.2), (-2, -2.6, 0.2)], 7), 0.17, "rubber", 8)
    k.cyl(0.3, 1.6, (-2.7, -2.65, 0.3), "gold", (0, 90, 8), seg=12, bevel=0.08)
    k.decal("serial", 2.0, 0.8, (8.42, 0, 8.6), (90, 0, -90))
    k.spot("surface", (0, 0, 18.9))
    k.spot("sound", (10.1, 0, 6.6))
    k.spot("serial", (8.5, 0, 9.4))


@product("none", 0, -18)
def speaker_portable(k):
    """A drum-shaped wireless speaker lying on its side."""
    k.move((0, 0, 4.3), (0, 90, 0))
    k.lathe([(0, -9.0), (3.0, -9.0), (3.5, -8.8), (4.0, -8.4), (4.0, 8.4), (3.5, 8.8), (3.0, 9.0), (0, 9.0)], mat="paint_teal", seg=48)
    k.lathe([(4.02, -6.9), (4.18, -6.7), (4.2, 0), (4.18, 6.7), (4.02, 6.9)], mat="felt_black", seg=72, wave=lambda a, z: 0.006 * math.sin(a * 36))
    for s in (-1, 1):
        k.lathe([(3.25, 9.0), (3.2, 9.3), (2.7, 9.35), (2.6, 8.9), (1.5, 8.6), (0.9, 8.8), (0, 8.9)] if s > 0 else [(0, -8.9), (0.9, -8.8), (1.5, -8.6), (2.6, -8.9), (2.7, -9.35), (3.2, -9.3), (3.25, -9.0)], mat="rubber", seg=40)
        k.torus(2.75, 0.12, (0, 0, s * 9.3), "chrome", seg=40, rseg=8)
        k.torus(4.05, 0.16, (0, 0, s * 7.0), "chrome", seg=48, rseg=8)
    k.move()
    k.prism(rounded(7.4, 1.7, 0.8, 6), 0.3, (0, 0, 8.45), "rubber", bevel=0.1)
    for i, x in enumerate((-2.6, -0.9, 0.9, 2.6)):
        k.cyl(0.52, 0.16, (x, 0, 8.66), "plastic_dark", seg=20, bevel=0.05)
        if i in (1, 2):
            k.box((0.5, 0.1, 0.05), (x, 0, 8.76), "ivory")
        if i == 2:
            k.box((0.1, 0.5, 0.05), (x, 0, 8.76), "ivory")
    k.tube(smooth_curve([(-9.3, 0, 6.3), (-10.6, 0, 7.6), (-10.9, 0.3, 5.0), (-10.2, 0.4, 2.4), (-9.3, 0, 2.6)], 6), 0.24, "leather_tan", 8, flat=0.6)
    for x in (-4.5, 4.5):
        k.box((1.2, 3.4, 0.5), (x, 0, 0.25), "rubber", bevel=0.15)
    k.prism(rounded(3.4, 1.1, 0.3, 4), 0.12, (0, -4.28, 4.3), "chrome", UP, bevel=0.03)
    k.decal("serial", 2.6, 1.0, (0, 0, 0.02), (180, 0, 0))
    k.spot("sound", (6.0, -4.1, 5.2))
    k.spot("battery", (2.6, -0.3, 8.7))
    k.spot("serial", (0, 1.4, 0.2))


@product("none", 0, 12)
def radio_vintage(k):
    k.prism(rounded(30, 19, 3.2, 8), 13, (0, 0, 10.3), "walnut", UP, bevel=0.5, seg=3)
    k.prism(rounded(27.4, 16.4, 2.2, 8), 0.5, (0, -6.45, 10.3), "paint_cream", UP, bevel=0.12)
    k.prism(rounded(12.6, 11.4, 1.2, 6), 0.3, (-6.4, -6.75, 10.9), "brass_bright", UP, bevel=0.08)
    k.prism(rounded(11.8, 10.6, 0.9, 6), 0.3, (-6.4, -6.9, 10.9), "leather_brown", UP)
    for i in range(13):
        k.cyl(0.16, 10.4, (-11.9 + i * 0.92, -7.05, 10.9), "brass_bright", seg=8)
    k.prism(rounded(13.0, 4.4, 0.5, 5), 0.3, (6.8, -6.75, 14.1), "brass_bright", UP, bevel=0.08)
    k.decal("radio", 12.2, 3.73, (6.8, -6.94, 14.1), UP, round_=0.2)
    for x, rad in ((3.0, 1.9), (10.6, 1.9)):
        k.lathe([(0, 1.9), (rad * 0.72, 1.9), (rad * 0.84, 1.7), (rad, 0.3), (rad * 1.12, 0), (0, 0)], (x, -6.7, 8.3), "ivory", UP, seg=36, wave=lambda a, z: 0.018 * math.sin(a * 18) if 0.2 < z < 1.8 else 0)
        k.cyl(rad * 0.55, 0.12, (x, -8.62, 8.3), "brass_bright", UP, seg=28, bevel=0.03)
        k.box((0.14, 0.1, rad * 0.5), (x + 0.5, -8.72, 9.0), "ebony", (0, 35, 0))
    for i in range(4):
        k.box((1.1, 0.9, 0.8), (4.3 + i * 1.65, -6.9, 4.9), "ivory", bevel=0.14)
    for x in (-11, 11):
        for y in (-4, 4):
            k.cyl(0.9, 0.9, (x, y, 0.45), "rubber", seg=18, bevel=0.1)
    k.tube(smooth_curve([(-9, 0, 19.7), (-8.6, 0, 22.2), (0, 0, 23.1), (8.6, 0, 22.2), (9, 0, 19.7)], 7), 0.42, "leather_brown", 10, flat=1.8)
    for x in (-9, 9):
        k.cyl(0.8, 0.5, (x, 0, 20.0), "brass_bright", seg=20, bevel=0.1)
    k.box((24, 0.4, 13), (0, 6.5, 10.3), "leather_brown", bevel=0.1)
    k.decal("serial", 5, 2, (0, 6.74, 6.5), (90, 0, 180))
    k.spot("sound", (-6.4, -7.1, 11))
    k.spot("joints", (10.6, -8.7, 8.3))
    k.spot("serial", (0, 6.8, 6.5))


def camera_body(k, w, h, d, skin, top, z=0):
    k.prism(rounded(w, d, d * 0.42, 6), h * 0.62, (0, 0, h * 0.36), skin, bevel=0.05)
    k.prism(rounded(w + 0.1, d + 0.1, d * 0.43, 6), h * 0.09, (0, 0, h * 0.045), top, bevel=0.1)
    k.prism(rounded(w + 0.1, d + 0.1, d * 0.43, 6), h * 0.3, (0, 0, h * 0.8), top, bevel=0.18, seg=3)


def barrel(k, x, z, y, rings, mat, glass):
    """Lens towards the viewer: rings = (radius, start, end) measured forward from the body front."""
    for i, (rad, a, b) in enumerate(rings):
        k.cyl(rad, b - a, (x, y - (a + b) / 2, z), mat[i % len(mat)], UP, seg=36, bevel=0.07)
    rad, end = rings[-1][0], rings[-1][2]
    k.lathe([(rad * 0.98, 0), (rad * 0.86, -0.05), (rad * 0.74, -0.6)], (x, y - end - 0.01, z), "metal_black", UP, seg=36)
    k.sphere(glass, (x, y - end + 0.45, z), "glass_black", (1, 1, 0.35), UP, seg=28, rings=8)


@product("none", 0, -12)
def camera_digital(k):
    k.prism([(-6.8, -1.9), (6.6, -1.9), (6.8, 1.6), (-5.0, 1.6), (-6.8, 1.0)][::-1], 8.6, (0, 0, 4.4), "plastic_black", bevel=0.45, seg=3)
    k.prism(rounded(3.6, 3.4, 1.3, 6), 8.2, (-5.6, -1.7, 4.3), "leather_black", bevel=0.5, seg=3)
    k.prism([(-2.9, 0), (2.9, 0), (2.0, 2.5), (1.2, 2.9), (-1.2, 2.9), (-2.0, 2.5)], 4.6, (0.6, -0.4, 8.5), "plastic_black", UP, bevel=0.3, seg=3)
    barrel(k, 0.6, 4.4, -1.6, [(3.7, 0, 0.5), (3.45, 0.5, 2.4), (3.6, 2.4, 4.6), (3.45, 4.6, 5.6)], ["steel", "plastic_black", "rubber", "plastic_black"], 2.7)
    k.torus(3.52, 0.07, (0.6, -6.6, 4.4), "gem_red", UP, seg=36, rseg=6)
    for i in range(36):
        a = 2 * math.pi * i / 36
        k.box((0.32, 1.9, 0.12), (0.6 + 3.63 * math.cos(a), -5.1, 4.4 + 3.63 * math.sin(a)), "rubber", (0, -math.degrees(a) + 90, 0))
    k.cyl(1.0, 0.7, (-4.4, 0.3, 9.0), "plastic_black", seg=24, bevel=0.1)
    k.cyl(0.62, 0.4, (-5.6, -2.0, 8.6), "chrome", (18, 0, 0), seg=20, bevel=0.08)
    k.cyl(1.15, 0.7, (5.0, 0.0, 9.0), "plastic_dark", seg=24, bevel=0.1)
    k.box((2.0, 1.9, 0.25), (0.6, 0.9, 11.4), "steel", bevel=0.05)
    k.prism(rounded(7.8, 5.6, 0.3, 3), 0.25, (-0.4, 1.75, 4.2), "glass_black", (90, 0, 180), bevel=0.05)
    k.prism(rounded(2.8, 1.9, 0.5, 4), 0.8, (0.6, 2.1, 9.4), "rubber", (90, 0, 180), bevel=0.1)
    for x, z in ((5.4, 6.6), (5.4, 5.3), (5.4, 2.6)):
        k.cyl(0.42, 0.25, (x, 1.7, z), "plastic_dark", (-90, 0, 0), seg=14, bevel=0.06)
    k.torus(0.8, 0.14, (5.4, 1.68, 3.95), "plastic_grey", (90, 0, 0), seg=20, rseg=6)
    k.prism(rounded(0.4, 3.6, 0.15, 3), 0.1, (6.75, -0.2, 4.6), "plastic_grey", (90, 0, 90))
    for s in (-1, 1):
        k.torus(0.45, 0.1, (s * 6.9, 0, 8.2), "steel", (0, 90, 0), seg=14, rseg=6)
    k.spot("surface", (-5.6, -3.4, 5.5))
    k.spot("lens", (0.6, -7.0, 4.4))
    k.spot("board", (6.75, -0.2, 4.6))


@product("none", 0, -12)
def camera_rangefinder(k):
    camera_body(k, 13.8, 7.6, 3.2, "leather_black", "chrome")
    barrel(k, 0.2, 3.2, -1.6, [(2.6, 0, 0.35), (2.3, 0.35, 1.1), (2.45, 1.1, 1.8), (2.1, 1.8, 2.5), (2.25, 2.5, 3.1)], ["chrome", "metal_black", "chrome", "metal_black", "chrome"], 1.6)
    k.cyl(0.35, 1.0, (-1.8, -2.6, 1.8), "chrome", (90, 0, 0), seg=14, bevel=0.1)
    for x, w, h in ((-5.2, 1.5, 1.0), (0.2, 1.2, 0.8), (4.6, 2.1, 1.3)):
        k.prism(rounded(w + 0.3, h + 0.3, 0.14, 3), 0.12, (x, -1.68, 6.5), "metal_black", UP, bevel=0.03)
        k.prism(rounded(w, h, 0.1, 3), 0.08, (x, -1.73, 6.5), "glass_black", UP)
    k.cyl(1.0, 0.65, (-3.8, 0, 7.9), "chrome", seg=28, bevel=0.08)
    k.cyl(0.95, 0.5, (3.4, 0, 7.85), "chrome", seg=28, bevel=0.08)
    k.cyl(0.42, 0.75, (1.4, -0.2, 7.95), "chrome", seg=18, bevel=0.08)
    k.box((2.9, 0.55, 0.2), (4.6, -0.6, 8.2), "chrome", (0, 0, -18), bevel=0.08)
    k.box((1.9, 1.7, 0.25), (-0.6, 0.2, 7.75), "steel", bevel=0.05)
    k.cyl(1.1, 0.5, (-5.6, 0.1, 7.85), "chrome", seg=28, bevel=0.08)
    k.decal("serial", 2.4, 0.95, (0, 0.1, 0.0), (180, 0, 0))
    k.cyl(0.5, 0.1, (-5.0, 1.66, 6.5), "metal_black", (-90, 0, 0), seg=16)
    for s in (-1, 1):
        k.torus(0.4, 0.09, (s * 7.05, 0, 6.2), "steel", (0, 90, 0), seg=14, rseg=6)
    k.tube(smooth_curve([(-7.2, 0, 6.0), (-8.6, 0.6, 3.6), (-7.0, 3.4, 0.4), (-1, 4.8, 0.3), (5.5, 3.8, 0.3), (8.4, 1.0, 2.6), (7.2, 0, 6.0)], 7), 0.42, "leather_brown", shape=[(-0.9, -0.22), (0.9, -0.22), (0.9, 0.22), (-0.9, 0.22)], up=(0, 0, 1))
    k.spot("surface", (-4.6, -1.7, 3))
    k.spot("lens", (0.2, -4.7, 3.2))
    k.spot("serial", (0, 0, 0))


# ------------------------------------------------------------------ jewellery


@product("ringbox")
def ring_gold_band(k):
    prof = [(0.86, -0.28), (0.9, -0.32), (1.0, -0.29), (1.06, -0.17), (1.08, 0), (1.06, 0.17), (1.0, 0.29), (0.9, 0.32), (0.86, 0.28), (0.85, 0), (0.86, -0.28)]
    k.lathe(prof, (0, 0, 1.08), "gold", UP, seg=64)
    for s in (-1, 1):
        k.torus(1.055, 0.022, (0, s * 0.18, 1.08), "gold", UP, seg=64, rseg=6)
    k.spot("hallmark", (0, 0.05, 0.25))
    k.spot("weight", (0.76, -0.3, 1.8))
    k.spot("acid", (-1.05, 0, 1.2))


def band(k, mat, R=0.95, w=0.17, top=0.3, h=0.13):
    """Shank that widens towards the top."""
    pts, wid = [], []
    n = 56
    for i in range(n):
        a = 2 * math.pi * i / n - math.pi / 2
        pts.append((R * math.cos(a), 0, R + h + R * math.sin(a)))
        wid.append(w + (top - w) * max(0, math.sin(a)) ** 3)
    bm_shape = [(math.cos(t), math.sin(t)) for t in np.linspace(0, 2 * math.pi, 12, endpoint=False)]
    secs = []
    for i, p in enumerate(pts):
        a = 2 * math.pi * i / n - math.pi / 2
        secs.append([(p[0] + math.cos(a) * h * x, wid[i] * y, p[2] + math.sin(a) * h * x) for x, y in bm_shape])
    secs.append(secs[0])
    k.loft(secs, mat, cap=False, angle=60)


@product("pad", 62)
def bracelet_silver(k):
    """Curb links in an oval, with a small engraved plate at the front."""
    n, path = 26, []
    for i in range(n):
        a = math.radians(-90 + 24 + (360 - 48) * i / (n - 1))
        path.append((3.6 * math.cos(a), 3.0 * math.sin(a), 0.32))
    for i, (x, y, z) in enumerate(path):
        q = path[min(n - 1, i + 1)]
        p = path[max(0, i - 1)]
        d = math.degrees(math.atan2(q[1] - p[1], q[0] - p[0]))
        k.move((x, y, z), (0, 0, d))
        k.tube([(0.56 * math.cos(t), 0.36 * math.sin(t), 0.11 * math.sin(2 * t)) for t in np.linspace(0, 2 * math.pi, 16, endpoint=False)], 0.13, "silver", 8, closed=True, r=(28, 0, 0))
    k.move()
    k.loft([[(x, -3.05 + y + 0.055 * x * x, z) for y, z in ((-0.5, 0.25), (0.5, 0.25), (0.52, 0.42), (0.34, 0.5), (-0.34, 0.5), (-0.52, 0.42))] for x in np.linspace(-1.55, 1.55, 9)], "silver", angle=50)
    for s in (-1, 1):
        k.torus(0.3, 0.09, (s * 1.66, -2.86, 0.36), "silver", (30, 0, 0), seg=18, rseg=8)
    k.cyl(0.24, 1.1, (0, 3.02, 0.36), "silver", (0, 90, 0), seg=16, bevel=0.08)
    k.spot("surface", (0.7, -3.1, 0.5))
    k.spot("hallmark", (0, 3.0, 0.6))
    k.spot("weight", (3.6, 0, 0.5))


@product("pad", 62)
def pocket_watch(k):
    R = 2.45
    k.lathe([(0, 0), (R * 0.72, 0.02), (R * 0.92, 0.18), (R, 0.5), (R * 0.98, 0.8), (R * 0.93, 0.95), (R * 0.88, 1.0), (R * 0.85, 0.9)], mat="silver", seg=60)
    k.decal("dial_pocket", R * 1.72, R * 1.72, (0, 0, 0.9), disc=True)
    for ang, ln, wd, z in ((-55, 0.44, 0.15, 0.95), (62, 0.66, 0.1, 0.97)):
        a = math.radians(ang)
        k.box((R * ln, wd, 0.03), (math.sin(a) * R * ln * 0.45, math.cos(a) * R * ln * 0.45, z), "metal_black", (0, 0, 90 - ang), bevel=0.01, seg=1)
    k.cyl(0.12, 0.1, (0, 0, 0.98), "silver", seg=14)
    k.sphere(R * 0.87, (0, 0, 0.94), "glass", (1, 1, 0.1), seg=36, rings=8)
    k.cyl(0.3, 0.5, (0, R + 0.18, 0.5), "silver", UP, seg=18, bevel=0.06)
    k.lathe([(0, -0.3), (0.42, -0.3), (0.5, -0.2), (0.5, 0.2), (0.42, 0.3), (0, 0.3)], (0, R + 0.62, 0.5), "silver", UP, seg=36, wave=lambda a, z: 0.05 * math.sin(a * 18))
    k.torus(0.72, 0.1, (0, R + 0.72, 0.5), "silver", seg=30, rseg=8)
    chain(k, smooth_curve([(0.3, R + 1.45, 0.25), (2.4, R + 1.5, 0.2), (3.9, 1.6, 0.2), (3.5, -1.6, 0.2), (4.3, -3.4, 0.2)], 10), "silver", 0.26, 0.075, 34)
    k.cyl(0.1, 1.5, (4.35, -3.75, 0.24), "silver", (0, 90, 25), seg=12, bevel=0.03)
    k.decal("serial", 2.0, 0.8, (0, 0, -0.01), (0, 180, 0))
    k.spot("surface", (-0.9, 0.9, 1.1))
    k.spot("movement", (0, R + 0.6, 0.6))
    k.spot("serial", (0, 0, 0))


@product("ringbox")
def ring_signet(k):
    band(k, "gold", 0.95, 0.24, 0.62, 0.15)
    k.loft([[(0.42 * x, 0.42 * y, 2.0) for x, y in circle(1, 32)], [(0.78 * x, 0.72 * y, 2.22) for x, y in circle(1, 32)], [(0.82 * x, 0.76 * y, 2.34) for x, y in circle(1, 32)], [(0.76 * x, 0.7 * y, 2.4) for x, y in circle(1, 32)]], "gold")
    k.prism(circle(0.62, 32, ry=0.56), 0.05, (0, 0, 2.4), "ebony", bevel=0.015)
    k.prism([(-0.2, -0.3), (0.2, -0.3), (0.26, 0.05), (0.13, 0.05), (0.13, 0.3), (-0.13, 0.3), (-0.13, 0.05), (-0.26, 0.05)], 0.05, (0, 0, 2.43), "gold", bevel=0.012)
    k.spot("hallmark", (0, 0, 0.28))
    k.spot("weight", (0.6, -0.4, 2.3))
    k.spot("acid", (-1.05, 0, 1.0))


def brilliant(k, r, at, mat="diamond", n=16):
    """Faceted round cut; flat shading shows the facets."""
    prof = [(0, -0.86), (0.98, -0.06), (1.0, 0.0), (0.82, 0.2), (0.54, 0.32), (0, 0.32)]
    k.lathe([(a * r, b * r) for a, b in prof], at, mat, seg=n, angle=0)


@product("ringbox")
def ring_diamond(k):
    band(k, "silver", 0.9, 0.13, 0.16, 0.1)
    k.lathe([(0.12, 0), (0.2, 0.1), (0.34, 0.42), (0.3, 0.42), (0.16, 0.12)], (0, 0, 1.92), "silver", seg=20)
    brilliant(k, 0.42, (0, 0, 2.52), n=16)
    for i in range(6):
        a = math.pi / 3 * i
        c, s = math.cos(a), math.sin(a)
        k.tube([(0.16 * c, 0.16 * s, 2.0), (0.38 * c, 0.38 * s, 2.35), (0.43 * c, 0.43 * s, 2.55), (0.36 * c, 0.36 * s, 2.64)], [0.045, 0.04, 0.045, 0.05], "silver", 8)
    for s in (-1, 1):
        for i in range(4):
            a = math.radians(90 + s * (24 + i * 11))
            brilliant(k, 0.105, (0.98 * math.cos(a), 0, 1.0 + 0.98 * math.sin(a) + 0.05), n=8)
    k.spot("hallmark", (0, 0, 0.12))
    k.spot("gem_uv", (0, 0, 2.6))
    k.spot("weight", (0.85, 0, 1.4))


def chain(k, path, mat, R, rad, n):
    """Interlocking oval links, alternately turned a quarter."""
    from mathutils import Vector

    pts = np.array(smooth_curve(path, 14, closed=True))
    seg = np.r_[0, np.cumsum(np.linalg.norm(np.diff(np.r_[pts, pts[:1]], axis=0), axis=1))]
    ring = np.r_[pts, pts[:1]]
    for i in range(n):
        s = seg[-1] * (i + 0.5) / n
        p = [np.interp(s, seg, ring[:, a]) for a in range(3)]
        q = [np.interp((s + 0.02) % seg[-1], seg, ring[:, a]) for a in range(3)]
        yaw = math.degrees(math.atan2(q[1] - p[1], q[0] - p[0]))
        oval = [(R * 1.35 * math.cos(t), R * 0.85 * math.sin(t), 0) for t in np.linspace(0, 2 * math.pi, 10, endpoint=False)]
        k.move(p, (0, 0, yaw))
        k.tube(oval, rad, mat, 5, closed=True, r=(35 if i % 2 else -35, 0, 0))
    k.move()


NECK = [(0, -7.5, 0.35), (3.6, -5.6, 0.35), (6.4, -1.0, 0.35), (6.2, 4.4, 0.35), (2.8, 7.8, 0.35), (-2.8, 7.8, 0.35), (-6.2, 4.4, 0.35), (-6.4, -1.0, 0.35), (-3.6, -5.6, 0.35)]


@product("pad", 62)
def necklace_chain(k):
    chain(k, NECK, "gold", 0.36, 0.1, 74)
    k.move((0, -9.2, 0.35))
    k.torus(0.32, 0.07, (0, 1.35, 0), "gold", (0, 90, 0), seg=16, rseg=6)
    k.prism(circle(1.15, 36), 0.24, mat="gold", bevel=0.07)
    k.torus(1.0, 0.07, (0, 0, 0.12), "gold", seg=36, rseg=6)
    k.prism([(0.72 * math.cos(a) * (1 if i % 2 else 0.45), 0.72 * math.sin(a) * (1 if i % 2 else 0.45)) for i, a in enumerate(np.linspace(0, 2 * math.pi, 16, endpoint=False))], 0.1, (0, 0, 0.14), "gold", bevel=0.02)
    k.move()
    k.cyl(0.3, 0.9, (0, 7.95, 0.35), "gold", (0, 90, 0), seg=12, bevel=0.08)
    k.spot("hallmark", (0, 7.95, 0.6))
    k.spot("weight", (0, -9.2, 0.5))
    k.spot("acid", (6.4, 0, 0.6))


@product("pad", 62)
def necklace_pearl(k):
    pts = np.array(smooth_curve(NECK, 20, closed=True))
    seg = np.r_[0, np.cumsum(np.linalg.norm(np.diff(np.r_[pts, pts[:1]], axis=0), axis=1))]
    loop = np.r_[pts, pts[:1]]
    n = 56
    for i in range(1, n):
        s = (seg[-1] * (i / n) + seg[-1] * 0.5) % seg[-1]  # the clasp sits at the back of the neck
        x, y = np.interp(s, seg, loop[:, 0]), np.interp(s, seg, loop[:, 1])
        rad = 0.3 + 0.12 * (1 - abs(i / n - 0.5) * 2)
        k.sphere(rad, (x, y, rad), "pearl", seg=12, rings=7)
    x, y = np.interp(seg[-1] / 2, seg, loop[:, 0]), np.interp(seg[-1] / 2, seg, loop[:, 1])
    k.cyl(0.32, 1.0, (x, y, 0.35), "gold", (0, 90, 0), seg=14, bevel=0.1)
    k.sphere(0.16, (x, y, 0.68), "gem_red", seg=10, rings=6)
    k.spot("surface", (6.4, 0, 0.7))
    k.spot("hallmark", (x, y, 0.7))
    k.spot("pearl_uv", (0, -7.5, 0.8))


def watch(k, R, dial, case, strap, bracelet=False, diver=False, square_lug=1.0):
    """Dial faces up; the strap closes into a loop underneath, as on a cushion."""
    top = 5.6
    k.move((0, 0, top))
    k.lathe([(0, -0.5), (R * 0.8, -0.5), (R * 0.95, -0.35), (R, 0), (R * 0.98, 0.3), (R * 0.9, 0.42), (R * 0.84, 0.42), (R * 0.82, 0.3)], mat=case, seg=48)
    if diver:
        k.lathe([(R * 0.84, 0.36), (R * 0.86, 0.5), (R * 0.99, 0.46), (R * 1.0, 0.34)], mat="chrome", seg=60, wave=lambda a, z: 0.012 * (1 if math.sin(a * 30) > 0 else 0) if z < 0.48 else 0)
        k.lathe([(R * 0.8, 0.44), (R * 0.86, 0.515), (R * 0.95, 0.49)], mat="paint_blue", seg=48)
        for i in range(12):
            a = math.pi / 6 * i
            k.box((0.06, 0.2 if i else 0.26, 0.03), (R * 0.9 * math.sin(a), R * 0.9 * math.cos(a), 0.52), "ivory", (0, 0, -math.degrees(a)))
        k.cyl(0.3, 0.4, (R + 0.22, 0, 0), "chrome", (0, 90, 0), seg=18, bevel=0.05)
        for s in (-1, 1):
            k.box((0.45, 0.35, 0.4), (R * 0.97, s * 0.48, 0), case, (0, 0, s * 14), bevel=0.08)
    else:
        k.lathe([(R * 0.82, 0.3), (R * 0.86, 0.5), (R * 0.93, 0.48), (R * 0.97, 0.34)], mat=case, seg=48)
        k.cyl(0.22, 0.32, (R + 0.16, 0, 0), case, (0, 90, 0), seg=16, bevel=0.05)
    k.decal(dial, R * 1.68, R * 1.68, (0, 0, 0.4), disc=True)
    for ang, ln, wd, z in ((-55, 0.45, 0.13, 0.44), (62, 0.68, 0.09, 0.46)):  # raised hands over the printed ones
        a = math.radians(ang)
        k.box((R * ln, wd, 0.025), (math.sin(a) * R * ln * 0.45, math.cos(a) * R * ln * 0.45, z), "chrome" if case != "gold" else "gold", (0, 0, 90 - ang), bevel=0.01, seg=1)
    k.cyl(0.1, 0.08, (0, 0, 0.47), case, seg=12)
    w = R * 0.52
    for sx in (-1, 1):
        for sy in (-1, 1):
            k.loft([[(sx * w * 1.05 + sx * dx * 0.42, sy * y, z + dz * h) for dx, dz in ((0, -1), (1, -1), (1, 1), (0, 1))] for y, z, h in ((R * 0.7, 0.05, 0.28), (R * 0.98, 0.0, 0.26), (R * 1.22, -0.28, 0.2), (R * 1.3, -0.5, 0.12))], case, angle=30)
    if not bracelet:
        k.cyl(R * 0.72, 0.05, (0, 0, -0.5), "steel", seg=32, bevel=0.02)
    k.decal("serial", R * 0.9, R * 0.36, (0, 0, -0.54), (0, 180, 0))
    k.move()
    loop = [(0, R * 1.22, top - 0.35), (0, R * 1.22 + 0.75, top - 1.3), (0, R * 1.15 + 0.7, 2.4), (0, 1.55, 0.55), (0, 0, 0.25), (0, -1.55, 0.55), (0, -R * 1.15 - 0.7, 2.4), (0, -R * 1.22 - 0.75, top - 1.3), (0, -R * 1.22, top - 0.35)]
    pts = smooth_curve(loop, 6)
    if bracelet:
        P_ = np.array(pts)
        s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P_, axis=0), axis=1))]
        n = 21
        for i in range(n):
            t = s[-1] * (i + 0.5) / n
            y, z = np.interp(t, s, P_[:, 1]), np.interp(t, s, P_[:, 2])
            y2, z2 = np.interp(t + 0.05, s, P_[:, 1]), np.interp(t + 0.05, s, P_[:, 2])
            r = math.degrees(math.atan2(z2 - z, y2 - y))
            L = s[-1] / n * 0.94
            for x, ww, m in ((0, w * 0.9, "chrome"), (-w * 0.78, w * 0.56, "steel"), (w * 0.78, w * 0.56, "steel")):
                k.box((ww, L, 0.3), (x, y, z), m, (r, 0, 0), bevel=0.06, seg=1)
    else:
        k.tube(pts, 1, strap, shape=[(-0.1, -w * 0.94), (0.06, -w * 0.94), (0.13, -w * 0.7), (0.13, w * 0.7), (0.06, w * 0.94), (-0.1, w * 0.94)], up=(0, 0, 1) if False else None)
        k.prism(rounded(w * 2.3, 1.1, 0.2, 3), 0.14, (0, -2.6, 1.42), case, (-60, 0, 0), bevel=0.03, holes=[rounded(w * 1.7, 0.65, 0.12, 3)])
    k.spot("surface", (R * 0.4, R * 0.3, top + 0.5))
    k.spot("movement", (R + 0.2, 0, top))
    k.spot("serial", (0, 0, top - 0.55))
    k.spot("weight", (0, -R * 1.22 - 0.7, top - 1.6))
    k.spot("hallmark", (-R, 0, top))


@product("cushion", 52)
def watch_field(k):
    watch(k, 1.9, "dial_field", "steel", "leather_tan")


@product("cushion", 52)
def watch_diver(k):
    watch(k, 2.1, "dial_diver", "steel", None, bracelet=True, diver=True)


@product("cushion", 52)
def watch_dress_gold(k):
    watch(k, 1.85, "dial_dress", "gold", "leather_brown")


# ------------------------------------------------------------------ collectibles


def coin(k, R, mat, face, d=0.26, reeds=80, wobble=0.0):
    rim = lambda a, z: (0.0032 * (1 if math.sin(a * reeds / 2) > 0 else -1)) if reeds else wobble * (math.sin(a * 3 + 1) + 0.6 * math.sin(a * 5) + 0.4 * math.sin(a * 11))  # noqa: E731
    h = d / 2
    k.lathe([(0, -h * 0.72), (R * 0.93, -h * 0.72), (R * 0.95, -h), (R * 0.985, -h), (R, -h * 0.8), (R, h * 0.8), (R * 0.985, h), (R * 0.95, h), (R * 0.93, h * 0.72), (0, h * 0.72)], (0, 0, h), mat, seg=160, wave=rim)
    k.decal(face, R * 1.88, R * 1.88, (0, 0, d - h * 0.28 + 0.006), disc=True, curve=0.02)
    k.decal(face, R * 1.88, R * 1.88, (0, 0, h * 0.28 - 0.006), (180, 0, 0), disc=True, curve=0.02)
    k.spot("edge", (0, -R, h))
    k.spot("weight", (R * 0.5, 0, d))
    k.spot("surface", (-R * 0.2, R * 0.3, d))
    k.spot("acid", (R * 0.55, -R * 0.5, d))
    k.spot("patina_uv", (-R * 0.4, -R * 0.2, d))


@product("coinstand", 72)
def coin_silver_dollar(k):
    coin(k, 1.9, "silver", "coin_silver")


@product("coinstand", 72)
def coin_gold_sovereign(k):
    coin(k, 1.45, "gold", "coin_gold", 0.22, 72)


@product("coinstand", 72)
def coin_ancient(k):
    coin(k, 1.45, "bronze", "coin_ancient", 0.36, 0, 0.012)


@product("easel", 70)
def trading_card(k):
    k.prism(rounded(6.7, 9.2, 0.3, 4), 0.09, (0, 0, 0.3), "paper")
    k.decal("card", 6.4, 8.9, (0, 0, 0.35), round_=0.25)
    k.prism(rounded(6.7, 9.2, 0.3, 4), 0.02, (0, 0, 0.24), "paint_blue")
    k.prism([(-1.4, 0), (0, 2.2), (1.4, 0), (0, -2.2)], 0.03, (0, 0, 0.225), "paper")
    k.prism(rounded(7.9, 10.6, 0.5, 5), 0.62, (0, 0, 0.31), "glass", bevel=0.12, holes=())
    for s in (-1, 1):
        k.box((0.28, 9.4, 0.5), (s * 3.62, 0, 0.31), "glass", bevel=0.05, seg=1)
        k.box((7.4, 0.35, 0.5), (0, s * 4.9, 0.31), "glass", bevel=0.05, seg=1)
        for t in (-1, 1):
            k.cyl(0.24, 0.66, (s * 3.6, t * 4.95, 0.31), "chrome", seg=14, bevel=0.03)
    k.spot("surface", (0.5, 1.5, 0.5))
    k.spot("card_uv", (0, -2.4, 0.5))
    k.spot("edge", (3.3, 3.8, 0.5))


@product("easel", 70)
def comic_book(k):
    W, H = 17.0, 25.6
    for i, (dx, rot) in enumerate(((0, 0), (0.08, 0.3), (0.02, -0.2))):  # a few loose sheets seen from the side
        k.box((W - 0.25 - i * 0.05, H - 0.2, 0.09), (dx, 0, 0.1 + i * 0.1), "paper", (0, 0, rot))
    k.decal("comic", W, H, (0, 0, 0.46), curve=0.1)
    k.box((W, H, 0.04), (0, 0, 0.42), "paper")
    k.box((W, H, 0.04), (0, 0, 0.02), "paint_cream")
    k.cyl(0.24, H, (-W / 2 + 0.02, 0, 0.24), "paint_cream", UP, seg=12)
    for y in (-7, 7):
        k.box((0.06, 1.3, 0.06), (-W / 2 - 0.2, y, 0.24), "steel", bevel=0.02, seg=1)
    k.spot("surface", (3, 4, 0.5))
    k.spot("edge", (W / 2, -9, 0.3))
    k.spot("card_uv", (-4, -8, 0.5))


@product("easel", 70)
def game_cartridge(k):
    k.prism([(-5.4, -4.6), (-5.0, -5.0), (5.0, -5.0), (5.4, -4.6), (5.4, 4.0), (4.7, 5.2), (-4.7, 5.2), (-5.4, 4.0)], 1.7, mat="plastic_grey", bevel=0.18, seg=3)
    k.prism(rounded(8.2, 7.3, 0.4, 4), 0.12, (0, 0.6, 0.86), "plastic_dark", bevel=0.03)
    k.decal("cartridge", 7.8, 6.93, (0, 0.6, 0.93), round_=0.25)
    for s in (-1, 1):
        for i in range(6):
            k.box((0.55, 0.28, 0.16), (s * 4.85, -2.4 + i * 0.95, 0.86), "plastic_dark", bevel=0.05, seg=1)
    k.box((7.4, 0.9, 0.9), (0, -4.9, 0), "metal_black", bevel=0.05)
    for i in range(14):
        k.box((0.3, 0.9, 0.08), ((i - 6.5) * 0.48, -5.05, 0.1), "gold")
    for x in (-4.4, 4.4):
        k.cyl(0.35, 0.1, (x, -4.0, -0.86), "steel", seg=14)
    k.decal("serial", 4, 1.6, (0, 1.0, -0.87), (0, 180, 0))
    k.spot("surface", (2.4, 2.4, 0.95))
    k.spot("board", (0, -5.2, 0.1))
    k.spot("serial", (0, 1.0, -0.88))


@product("none", 0, -10)
def toy_robot(k):
    k.box((8.0, 5.4, 8.6), (0, 0, 11.6), "paint_red", bevel=0.35)
    k.decal("robot", 6.8, 7.4, (0, -2.72, 11.6), UP)
    k.box((6.0, 4.6, 4.8), (0, 0, 19.2), "paint_teal", bevel=0.4)
    k.cyl(1.3, 0.9, (0, 0, 16.3), "chrome", seg=20)
    for s in (-1, 1):
        k.cyl(0.85, 0.5, (s * 1.35, -2.4, 19.9), "chrome", UP, seg=22, bevel=0.08)
        k.cyl(0.6, 0.12, (s * 1.35, -2.7, 19.9), "flame", UP, seg=20)
        k.cyl(0.9, 0.7, (s * 3.3, 0, 19.3), "paint_red", (0, 90, 0), seg=18, bevel=0.1)
        k.tube([(s * 3.4, 0, 19.3), (s * 4.1, 0, 20.4), (s * 4.1, 0, 21.8)], 0.12, "chrome", 8)
        k.sphere(0.3, (s * 4.1, 0, 21.9), "paint_red", seg=12, rings=8)
        k.cyl(1.35, 1.0, (s * 4.4, 0, 14.2), "chrome", (0, 90, 0), seg=22, bevel=0.1)
        k.box((1.9, 2.4, 6.4), (s * 5.7, 0, 11.6), "paint_teal", bevel=0.25)
        k.cyl(0.8, 1.1, (s * 5.7, 0, 8.1), "chrome", seg=16)
        for t in (-1, 1):
            k.box((0.45, 1.3, 2.2), (s * 5.7 + t * 0.75, 0, 6.6), "paint_red", (0, t * 12, 0), bevel=0.12)
        k.box((2.6, 3.4, 5.6), (s * 2.1, 0, 4.6), "paint_teal", bevel=0.25)
        k.box((3.2, 5.6, 2.0), (s * 2.1, -0.5, 1.0), "paint_red", bevel=0.35)
        k.cyl(0.5, 3.4, (s * 2.1, 0, 7.4), "chrome", (0, 90, 0), seg=14)
    for i in range(4):
        k.box((3.0, 0.15, 0.25), (0, -2.35, 17.7 + i * 0.36), "chrome")
    k.cyl(0.5, 1.8, (0, 3.2, 11.5), "steel", UP, seg=14)
    k.torus(0.9, 0.22, (-0.9, 4.0, 11.5), "steel", UP, seg=20, rseg=8)
    k.torus(0.9, 0.22, (0.9, 4.0, 11.5), "steel", UP, seg=20, rseg=8)
    k.decal("serial", 2.6, 1.0, (0, 2.72, 14.2), (90, 0, 180))
    k.spot("surface", (2.5, -2.7, 14.5))
    k.spot("joints", (4.9, 0, 14.2))
    k.spot("maker_mark", (0, 2.75, 14.2))


@product("none", 0, -28)
def model_car(k):
    # a die-cast roadster, length along X, driver's side towards the viewer
    def ring(x, w, zlo, zhi, r=0.7):
        return [(x, y, (zlo + zhi) / 2 + z) for y, z in rounded(w, zhi - zlo, min(r, (zhi - zlo) * 0.45), 4)]

    body = [(-8.9, 4.6, 1.5, 2.6), (-8.5, 6.0, 1.1, 3.3), (-6.5, 6.9, 0.95, 3.75), (-3.0, 7.1, 0.95, 3.85), (0.5, 7.0, 0.95, 3.7), (4.0, 6.9, 0.95, 3.6), (7.0, 6.5, 1.0, 3.25), (8.5, 5.6, 1.2, 2.8), (9.0, 4.2, 1.5, 2.4)]
    k.loft([ring(*s) for s in body], "paint_red", angle=30)
    k.loft([ring(-6.4, 4.6, 3.4, 3.9), ring(-4.6, 5.5, 3.4, 5.2), ring(-1.6, 5.6, 3.4, 5.6), ring(0.6, 5.5, 3.4, 5.35), ring(2.6, 5.0, 3.3, 3.7)], "glass_black", angle=30)
    k.loft([ring(-4.4, 4.9, 5.0, 5.35, 0.2), ring(-3.0, 5.2, 5.3, 5.72, 0.2), ring(-1.2, 5.2, 5.3, 5.74, 0.2), ring(0.2, 4.9, 5.2, 5.5, 0.2)], "paint_red", angle=30)
    for x, y in ((-5.4, 1), (-5.4, -1), (5.4, 1), (5.4, -1)):
        k.torus(1.25, 0.5, (x, y * 3.15, 1.6), "rubber", UP, seg=28, rseg=10)
        k.cyl(1.0, 0.7, (x, y * 3.2, 1.6), "chrome", UP, seg=24, bevel=0.12)
        k.cyl(0.3, 0.9, (x, y * 3.2, 1.6), "steel", UP, seg=12, bevel=0.08)
        for i in range(5):
            a = 2 * math.pi * i / 5
            k.box((0.8, 0.1, 0.2), (x + 0.6 * math.cos(a), y * 3.57, 1.6 + 0.6 * math.sin(a)), "metal_black", (0, -math.degrees(a), 0))
        arch = [(1.75 * math.cos(t), 1.75 * math.sin(t)) for t in np.linspace(math.radians(-10), math.radians(190), 16)] + [(1.95 * math.cos(t), 1.95 * math.sin(t)) for t in np.linspace(math.radians(190), math.radians(-10), 16)]
        k.prism(arch, 0.35, (x, y * 3.4, 1.6), "paint_red", UP, bevel=0.06)
    for s in (-1, 1):
        k.cyl(0.55, 0.4, (8.55, s * 1.95, 2.7), "chrome", (0, 78, 0), seg=18, bevel=0.06)
        k.sphere(0.42, (8.7, s * 1.95, 2.75), "ivory", (1, 1, 0.5), (0, 78, 0), seg=14, rings=8)
        k.cyl(0.35, 0.2, (-8.75, s * 1.9, 2.6), "gem_red", (0, 90, 0), seg=14, bevel=0.04)
        k.box((6.6, 0.12, 0.12), (0.2, s * 3.55, 2.35), "chrome", bevel=0.03, seg=1)
        k.box((0.9, 0.16, 0.18), (-1.6, s * 3.53, 3.2), "chrome", bevel=0.04, seg=1)
        k.box((0.5, 0.7, 0.45), (1.6, s * 3.2, 4.0), "chrome", bevel=0.12)
    k.box((0.35, 5.6, 0.55), (9.1, 0, 1.5), "chrome", bevel=0.15)
    k.box((0.35, 5.4, 0.55), (-9.05, 0, 1.5), "chrome", bevel=0.15)
    for i in range(6):
        k.box((0.12, 0.12, 0.7), (9.0, -0.75 + i * 0.3, 2.15), "chrome")
    k.box((12, 5.0, 0.25), (0, 0, 0.95), "metal_black")
    k.decal("serial", 3.2, 1.25, (0, 0, 0.8), (180, 0, 0))
    k.spot("surface", (5.5, 0, 3.6))
    k.spot("joints", (5.4, -3.5, 1.6))
    k.spot("maker_mark", (0, 0, 0.85))


@product("pad", 66)
def medal_service(k):
    for s, m in ((-1.35, "paint_blue"), (0, "ivory"), (1.35, "paint_red")):
        k.box((1.36, 5.0, 0.12), (s, 3.4, 0.2), m, bevel=0.02, seg=1)
    k.prism([(-2.03, 0.9), (2.03, 0.9), (0, -0.9)][::-1], 0.12, (0, 0, 0.2), "ivory")
    k.box((4.6, 0.7, 0.3), (0, 6.0, 0.25), "brass_bright", bevel=0.1)
    k.box((4.6, 0.45, 0.3), (0, 0.9, 0.3), "brass_bright", bevel=0.1)
    k.torus(0.42, 0.09, (0, -0.95, 0.3), "brass_bright", seg=18, rseg=8)
    star = [((2.5 if i % 2 == 0 else 1.75) * math.sin(math.pi * i / 8), (2.5 if i % 2 == 0 else 1.75) * math.cos(math.pi * i / 8)) for i in range(16)][::-1]
    k.prism(star, 0.22, (0, -3.6, 0.2), "brass_bright", bevel=0.07)
    k.lathe([(0, 0.0), (1.55, 0.0), (1.62, 0.12), (1.5, 0.2), (1.42, 0.14)], (0, -3.6, 0.3), "brass_bright", seg=48)
    k.decal("medal", 2.9, 2.9, (0, -3.6, 0.455), disc=True, curve=0.03)
    k.box((3.4, 0.16, 0.12), (0, 6.0, 0.02), "steel", bevel=0.04, seg=1)
    k.decal("serial", 1.9, 0.75, (0, -3.6, 0.085), (0, 180, 0))
    k.spot("surface", (0.4, -3.2, 0.5))
    k.spot("maker_mark", (0, -3.6, 0.08))
    k.spot("edge", (2.3, -3.6, 0.25))


# ------------------------------------------------------------------ antiques


@product("none", 0, -20)
def compass_brass(k):
    k.lathe([(0, 0), (3.4, 0), (3.8, 0.2), (3.9, 0.7), (3.8, 1.5), (3.95, 1.6), (3.95, 1.85), (3.7, 1.95), (3.45, 1.95), (3.4, 1.5)], mat="brass", seg=56)
    k.decal("compass", 6.7, 6.7, (0, 0, 1.52), disc=True)
    k.cyl(0.2, 0.3, (0, 0, 1.65), "brass_bright", seg=14, bevel=0.04)
    k.prism([(-0.22, 0), (0, 2.5), (0.22, 0)][::-1], 0.05, (0, 0, 1.75), "paint_red", (0, 0, -24))
    k.prism([(-0.22, 0), (0, -2.5), (0.22, 0)], 0.05, (0, 0, 1.75), "steel", (0, 0, -24))
    k.sphere(3.42, (0, 0, 1.75), "glass", (1, 1, 0.09), seg=32, rings=8)
    k.cyl(0.35, 2.0, (0, 3.95, 1.75), "brass", (0, 90, 0), seg=14, bevel=0.06)
    k.move((0, 3.95, 1.95), (112, 0, 0))  # the opened lid; its inside faces the viewer
    k.lathe([(0, 0.55), (2.6, 0.5), (3.6, 0.3), (3.95, 0), (3.85, -0.35), (3.7, -0.35), (3.7, -0.05), (3.4, 0.12), (0, 0.32)], (0, 3.95, 0), "brass", seg=56)
    k.torus(2.2, 0.06, (0, 3.95, 0.22), "brass_bright", seg=48, rseg=6)
    k.move()
    k.cyl(0.35, 0.8, (0, -4.2, 1.2), "brass", UP, seg=14, bevel=0.06)
    k.torus(0.8, 0.12, (0, -5.2, 0.6), "brass", (30, 0, 0), seg=26, rseg=8)
    k.decal("serial", 2.4, 0.95, (0, 0, -0.01), (180, 0, 0))
    k.spot("surface", (2.4, -2.4, 1.9))
    k.spot("maker_mark", (0, 0, 0))
    k.spot("joints", (0.8, 4.0, 1.8))


@product("none", 0, -24)
def teapot_copper(k):
    k.lathe([(0, 0), (6.2, 0), (6.6, 0.25), (6.5, 0.7), (7.6, 1.6), (9.0, 3.6), (9.6, 6.0), (9.1, 8.6), (7.4, 10.8), (5.2, 12.0), (4.4, 12.3), (4.3, 12.7), (4.6, 12.9), (4.6, 13.2), (4.0, 13.2)], mat="copper", seg=52)
    k.torus(9.62, 0.14, (0, 0, 6.0), "brass_bright", seg=56, rseg=8)
    k.lathe([(0, 15.1), (1.0, 15.0), (2.6, 14.4), (4.0, 13.6), (4.4, 13.25), (4.2, 13.1), (0, 13.1)][::-1], mat="copper", seg=44)
    k.lathe([(0, 17.2), (0.7, 17.0), (1.0, 16.4), (0.7, 15.8), (0.35, 15.5), (0.5, 15.0), (0, 15.0)][::-1], mat="brass_bright", seg=24)
    k.tube(smooth_curve([(8.0, 0, 4.2), (11.0, 0, 5.4), (12.6, 0, 8.6), (13.6, 0, 11.4), (15.0, 0, 12.6)], 6), [2.1, 1.75, 1.2, 0.9, 0.85], "copper", 18)
    k.torus(0.84, 0.12, (15.0, 0, 12.6), "brass_bright", (0, 50, 0), seg=20, rseg=8)
    for s in (-1, 1):
        k.cyl(0.75, 0.6, (s * 7.2, 0, 11.3), "brass_bright", (0, s * 50, 0), seg=18, bevel=0.1)
    k.tube(smooth_curve([(-7.4, 0, 11.4), (-8.6, 0, 15.6), (-5.0, 0, 20.4), (0, 0, 21.8), (5.0, 0, 20.4), (8.6, 0, 15.6), (7.4, 0, 11.4)], 6), 0.36, "brass", 10)
    k.lathe([(0.0, -4.2), (0.6, -4.2), (0.9, -3.0), (1.0, 0), (0.9, 3.0), (0.6, 4.2), (0, 4.2)], (0, 0, 21.7), "walnut", (0, 90, 0), seg=22)
    k.decal("serial", 2.6, 1.0, (0, 0, -0.01), (180, 0, 0))
    k.spot("surface", (-2, -9.2, 7.5))
    k.spot("joints", (9.0, -1.6, 5.0))
    k.spot("maker_mark", (0, 0, 0))


@product("none", 0, 24)
def binoculars(k):
    """Field glasses lying on the table, lenses forward."""
    for s in (-1, 1):
        k.move((s * 4.1, 0, 3.4), (90, 0, 0))
        k.lathe([(2.2, 9.0), (2.9, 9.0), (3.05, 8.7), (3.05, 7.4), (2.7, 6.9), (2.5, 2.0), (2.75, 1.7), (2.75, -1.6), (2.1, -2.2), (1.55, -2.8), (1.5, -5.6), (1.9, -5.9), (2.05, -6.3), (2.05, -7.2), (1.7, -7.4), (1.0, -7.3)], mat="metal_black", seg=40)
        k.lathe([(2.56, 6.6), (2.64, 6.5), (2.58, 2.2), (2.5, 2.1)], mat="leather_black", seg=40)
        k.torus(2.98, 0.13, (0, 0, 8.95), "brass_bright", seg=40, rseg=8)
        k.torus(2.06, 0.1, (0, 0, -6.2), "brass_bright", seg=32, rseg=8)
        k.sphere(2.3, (0, 0, 8.3), "glass_black", (1, 1, 0.22), seg=32, rings=8)
        k.sphere(1.2, (0, 0, -7.1), "glass_black", (1, 1, 0.2), seg=22, rings=8)
    k.move()
    for y, r in ((-2.6, 0.62), (3.6, 0.62)):
        k.box((4.6, 1.5, 0.7), (0, y, 4.0), "metal_black", bevel=0.2)
    k.cyl(0.5, 9.4, (0, 0.6, 4.1), "brass_bright", UP, seg=18, bevel=0.08)
    k.lathe([(0, -0.8), (1.0, -0.8), (1.1, -0.65), (1.1, 0.65), (1.0, 0.8), (0, 0.8)], (0, 1.0, 4.4), "metal_black", UP, seg=40, wave=lambda a, z: 0.03 * math.sin(a * 20))
    k.tube(smooth_curve([(-6.9, 2.5, 3.6), (-9.0, 3.0, 1.0), (-7.5, 8.5, 0.3), (0, 11.0, 0.3), (7.5, 8.5, 0.3), (9.0, 3.0, 1.0), (6.9, 2.5, 3.6)], 7), 0.34, "leather_brown", 8, flat=0.4)
    k.decal("serial", 2.0, 0.8, (4.1, -0.2, 0.62), (180, 0, 0))
    k.spot("lens", (-4.1, -8.6, 3.6))
    k.spot("joints", (0, 1.0, 5.4))
    k.spot("maker_mark", (4.1, -0.2, 0.6))


@product("none")
def candlestick_brass(k):
    k.lathe([(0, 0), (5.4, 0), (5.6, 0.3), (5.3, 0.8), (4.6, 1.1), (4.3, 1.7), (3.0, 2.2), (1.5, 2.8), (1.1, 3.6), (1.7, 4.2), (1.75, 4.6), (1.1, 5.2), (0.85, 6.5), (1.0, 8.5), (1.45, 10.5), (1.6, 11.6), (1.1, 12.4), (0.9, 13.0), (1.5, 13.5), (1.5, 13.9), (0.95, 14.4), (0.9, 15.4), (1.25, 16.6), (1.35, 18.2), (3.0, 18.5), (3.2, 18.8), (3.0, 19.0), (1.45, 18.9), (1.2, 18.7), (1.15, 18.0), (0, 18.0)], mat="brass", seg=44)
    k.lathe([(0, 0), (1.1, 0), (1.1, 6.8), (0.95, 7.2), (0.5, 7.25), (0.2, 7.0), (0, 7.0)], (0, 0, 18.1), "ivory", seg=28, wave=lambda a, z: 0.03 * math.sin(a * 3 + z))
    for a, l in ((0.6, 2.4), (2.4, 3.6), (4.4, 1.8)):
        k.tube([(1.1 * math.cos(a), 1.1 * math.sin(a), 25.2), (1.18 * math.cos(a), 1.18 * math.sin(a), 25.2 - l * 0.5), (1.14 * math.cos(a), 1.14 * math.sin(a), 25.2 - l)], [0.16, 0.14, 0.24], "ivory", 8)
    k.tube([(0, 0, 25.0), (0.05, 0, 25.7), (0.25, 0, 26.1)], 0.07, "ebony", 6)
    k.decal("serial", 2.6, 1.0, (0, 0, -0.01), (180, 0, 0))
    k.spot("surface", (0, -1.7, 11.4))
    k.spot("maker_mark", (0, 0, 0))
    k.spot("weight", (0, -4.6, 1.2))


@product("none")
def oil_lamp(k):
    k.lathe([(0, 0), (6.2, 0), (6.5, 0.4), (6.0, 1.0), (4.6, 1.5), (3.2, 2.6), (2.2, 4.4), (2.0, 6.0), (2.6, 7.0), (2.6, 7.4), (2.0, 8.0)], mat="brass", seg=44)
    k.lathe([(0, 7.8), (2.2, 7.8), (4.8, 8.8), (6.3, 10.6), (6.4, 12.4), (5.4, 14.0), (3.4, 15.0), (2.0, 15.4), (0, 15.4)], mat="brass", seg=44, wave=lambda a, z: 0.025 * math.cos(a * 12) * (1 if 9 < z < 13.9 else 0))
    k.lathe([(2.2, 15.2), (2.6, 15.6), (2.6, 16.4), (3.3, 16.8), (3.5, 17.6), (3.4, 18.4), (3.1, 18.4), (3.0, 17.2), (0, 17.0)], mat="brass_bright", seg=36)
    for i in range(12):
        a = math.pi / 6 * i
        k.box((0.16, 0.5, 1.3), (3.45 * math.cos(a), 3.45 * math.sin(a), 18.6), "brass_bright", (0, 0, math.degrees(a) + 90), bevel=0.04, seg=1)
    k.cyl(0.25, 3.4, (3.6, 0, 16.0), "brass", (0, 90, 0), seg=12)
    k.lathe([(0, -0.15), (0.8, -0.15), (0.85, 0), (0.8, 0.15), (0, 0.15)], (5.4, 0, 16.0), "brass_bright", (0, 90, 0), seg=24, wave=lambda a, z: 0.04 * math.sin(a * 12))
    k.box((1.6, 0.35, 1.0), (0, 0, 17.6), "paper", bevel=0.05)
    k.lathe([(3.0, 18.3), (3.05, 19.2), (4.6, 21.6), (4.9, 23.6), (4.2, 26.0), (3.0, 28.4), (2.5, 31.0), (2.5, 34.5), (2.42, 34.5), (2.42, 31.0), (2.9, 28.4), (4.1, 26.0), (4.8, 23.6), (4.5, 21.6), (2.95, 19.2)], mat="glass", seg=40)
    k.lathe([(0, 18.0), (0.55, 18.6), (0.62, 19.4), (0.35, 20.6), (0, 21.8)], mat="flame", seg=16, squash=(1, 0.5))
    k.spot("surface", (0, -4.8, 24))
    k.spot("joints", (5.4, 0, 16))
    k.spot("patina_uv", (0, -6.3, 11.5))


@product("none", 0, -14)
def typewriter(k):
    side = [(-14, 0), (14, 0), (14, 9.5), (11, 12.5), (1.5, 12.5), (-3.5, 9.0), (-9, 5.2), (-14, 3.4)]  # x = depth towards the back
    for s in (-1, 1):
        k.prism(side, 2.0, (s * 14.2, 0, 0), "paint_black", (90, 0, 90), bevel=0.35, seg=2)
    k.box((27, 27, 2.2), (0, 0.4, 1.1), "paint_black", bevel=0.3)
    k.box((27, 9, 9.6), (0, 8.6, 6.4), "paint_black", bevel=0.4)
    k.prism([(-14, 2.0), (-13.4, 3.0), (-3.2, 8.4), (-1.0, 11.0), (4, 11.6), (4, 2.0)], 26.6, (0, 0, 0), "metal_black", (90, 0, 90), bevel=0.1)
    for row in range(4):
        y, z = -12.4 + row * 3.05, 4.5 + row * 1.75
        n = 11 if row else 1
        for i in range(n):
            if not row:
                k.box((15, 1.5, 0.7), (0, y, z), "paint_black", bevel=0.25)
                continue
            x = (i - 5) * 2.15 + (row % 2) * 0.9 - 0.45
            k.cyl(0.13, 2.2, (x, y, z - 1.1), "steel", seg=6)
            k.cyl(0.86, 0.32, (x, y, z), "chrome", seg=16, bevel=0.07)
            u, v = (i % 10), row - 1
            _key(k, u, v, (x, y, z + 0.17))
    for i in range(27):  # the fan of type bars
        a = math.radians(200 + 140 * i / 26)
        k.tube([(5.8 * math.cos(a), 1.5 + 4.6 * math.sin(a) * 0.55, 11.4), (1.6 * math.cos(a), 1.3 + 1.2 * math.sin(a), 12.2)], 0.11, "steel", 5)
    k.torus(6.4, 0.5, (0, 1.6, 11.5), "chrome", seg=30, rseg=8, arc=-180)
    k.cyl(2.0, 30, (0, 7.2, 14.8), "rubber", (0, 90, 0), seg=28)
    for s in (-1, 1):
        k.cyl(1.5, 2.0, (s * 17.4, 7.2, 14.8), "paint_black", (0, 90, 0), seg=24, bevel=0.2)
        k.cyl(0.35, 4, (s * 15.5, 7.2, 14.8), "steel", (0, 90, 0), seg=10)
        k.box((0.6, 5.6, 3.6), (s * 15.2, 7.6, 13.8), "steel", bevel=0.2)
        k.lathe([(0, 0), (2.7, 0), (2.8, 0.25), (2.7, 0.5), (0.9, 0.55), (0.9, 0.9), (0, 0.9)], (s * 7.2, 6.2, 12.6), "metal_black", seg=30)
        k.cyl(1.6, 1.4, (s * 11.5, -11.0, 0.3), "rubber", seg=14)
        k.cyl(1.6, 1.4, (s * 11.5, 11.0, 0.3), "rubber", seg=14)
    k.box((31, 5.2, 0.5), (0, 9.6, 12.8), "steel", bevel=0.12)
    k.tube(smooth_curve([(-16.6, 6.0, 15.4), (-19.0, 4.0, 16.4), (-20.5, 1.2, 16.2)], 6), [0.3, 0.28, 0.5], "chrome", 10)
    k.box((21, 0.12, 19), (0, 9.6, 24.0), "paper", (-13, 0, 0))
    k.cyl(0.22, 29, (0, 5.4, 16.6), "steel", (0, 90, 0), seg=8)
    k.prism(rounded(12, 2.0, 0.5, 4), 0.1, (0, -1.7, 10.4), "brass_bright", (52, 0, 0), bevel=0.03)
    k.decal("serial", 3.6, 1.45, (0, 13.15, 7.5), (90, 0, 180))
    k.spot("surface", (-14.5, -9, 5.0))
    k.spot("joints", (0, -1, 12))
    k.spot("serial", (0, 13.1, 7.5))


def _key(k, u, v, at):
    """One lettered key top cut from the key sheet (10 columns, 3 rows)."""
    full = kit.DECALS["typekeys"]
    w, h = (full[2] - full[0]) / 10, (full[3] - full[1]) / 3
    kit.DECALS["_key"] = [full[0] + u * w, full[3] - (v + 1) * h, full[0] + (u + 1) * w, full[3] - v * h]
    k.decal("_key", 1.5, 1.5, at, disc=True)


@product("none")
def mantel_clock(k):
    k.box((26, 13, 1.6), (0, 0, 0.8), "mahogany", bevel=0.35)
    k.box((24, 11.6, 1.2), (0, 0, 2.2), "mahogany", bevel=0.3)
    arch = [(-9.4, 0), (9.4, 0), (9.4, 13)] + [(9.4 * math.cos(t), 13 + 9.4 * math.sin(t)) for t in np.linspace(0.12, math.pi - 0.12, 22)] + [(-9.4, 13)]
    k.prism(arch, 9.6, (0, 0, 2.8), "mahogany", UP, bevel=0.25, grain="y")
    trim = [(x * 1.07, y * 1.02) for x, y in arch[2:]]
    k.tube([(x, -5.0, 2.8 + y) for x, y in trim], 0.45, "mahogany", 10)
    for s in (-1, 1):
        k.lathe([(0, 0), (1.3, 0), (1.3, 0.8), (0.95, 1.1), (0.85, 5.5), (0.8, 10.5), (1.0, 10.9), (1.3, 11.3), (1.3, 12.2), (0, 12.2)], (s * 10.6, -4.6, 2.8), "mahogany", seg=20)
        k.lathe([(0, 0), (1.1, 0), (1.35, 0.5), (0.8, 1.2), (0, 1.9)], (s * 10.6, -4.6, 15.0), "brass_bright", seg=20)
        k.sphere(1.0, (s * 10.5, -4.6, 0.0), "brass_bright", (1, 1, 0.7), seg=14, rings=8)
        k.sphere(1.0, (s * 10.5, 4.6, 0.0), "brass_bright", (1, 1, 0.7), seg=14, rings=8)
    k.lathe([(6.6, 0), (7.5, 0.1), (7.6, 0.5), (7.2, 0.9), (6.7, 0.7), (6.55, 0.25)], (0, -4.75, 15.2), "brass_bright", UP, seg=52)
    k.decal("dial_clock", 13.4, 13.4, (0, -4.95, 15.2), UP, disc=True)
    for ang, ln, wd in ((-58, 3.6, 0.42), (62, 5.4, 0.3)):
        a = math.radians(ang)
        k.box((ln, wd, 0.08), (math.sin(a) * ln * 0.42, -5.15, 15.2 + math.cos(a) * ln * 0.42), "metal_black", (90, 0, 0), bevel=0.02, seg=1) if False else k.prism([(-ln * 0.15, -wd / 2), (ln * 0.7, -wd / 2), (ln, 0), (ln * 0.7, wd / 2), (-ln * 0.15, wd / 2)], 0.08, (0, -5.15, 15.2), "metal_black", (90, -(90 - ang), 0))
    k.cyl(0.35, 0.3, (0, -5.2, 15.2), "brass_bright", UP, seg=16, bevel=0.05)
    k.prism(rounded(7.4, 3.0, 0.6, 4), 0.25, (0, -4.9, 5.2), "brass_bright", UP, bevel=0.06)
    k.prism(rounded(6.6, 2.3, 0.45, 4), 0.1, (0, -5.05, 5.2), "metal_black", UP, bevel=0.03)
    k.cyl(1.0, 0.16, (0, -5.12, 5.2), "brass_bright", UP, seg=24, bevel=0.04)
    k.prism(rounded(11, 12, 0.6, 4), 0.3, (0, 4.9, 12), "walnut", (90, 0, 180), bevel=0.06, grain="y")
    k.cyl(0.4, 0.5, (-4, 5.1, 12), "brass", (90, 0, 0), seg=14)
    k.decal("serial", 3.4, 1.35, (1, 5.07, 14), (90, 0, 180))
    k.spot("movement", (0, -5.2, 15.2))
    k.spot("maker_mark", (1, 5.1, 14))
    k.spot("patina_uv", (0, -5.1, 5.2))


@product("none")
def vase_porcelain(k):
    shape = smooth_curve([(4.6, 0.2, 0), (4.9, 1.2, 0), (7.6, 6, 0), (10.4, 13, 0), (10.8, 18, 0), (8.6, 23, 0), (4.9, 26.2, 0), (3.7, 28.4, 0), (3.9, 31, 0), (5.4, 33.2, 0)], 5)
    outer = [(p[0], p[1]) for p in shape]
    body = [p for p in outer if 1.2 <= p[1] <= 24.5]
    k.lathe(body, mat="decals", seg=56, decal=("vase", body[0][1], body[-1][1]), angle=60)
    k.lathe([(0, 0.5), (4.2, 0.5), (4.3, 0), (4.6, 0.2)] + [p for p in outer if p[1] <= body[0][1]], mat="porcelain", seg=56, angle=60)
    k.lathe([p for p in outer if p[1] >= body[-1][1]] + [(5.3, 33.5), (5.0, 33.4), (3.5, 31), (3.3, 28.4), (4.4, 26), (0, 25)], mat="porcelain", seg=56, angle=60)
    for z, r in ((26.4, 4.82), (32.9, 5.22)):
        k.torus(r, 0.1, (0, 0, z), "paint_blue", seg=56, rseg=6)
    k.decal("serial", 3.0, 1.2, (0, 0, 0.45), (180, 0, 0))
    k.spot("surface", (0, -10.7, 16))
    k.spot("maker_mark", (0, 0, 0.4))
    k.spot("patina_uv", (0, -4.0, 29.5))


@product("none", 0, -25)
def gramophone(k):
    k.box((34, 34, 2), (0, 0, 1), "mahogany", bevel=0.5)
    k.box((31, 31, 11), (0, 0, 7.4), "mahogany", bevel=0.3)
    k.box((33.4, 33.4, 1.8), (0, 0, 13.6), "mahogany", bevel=0.5)
    for s in (-1, 1):
        for t in (-1, 1):
            k.lathe([(0, 0), (1.1, 0), (1.1, 0.8), (0.85, 1.2), (0.9, 5.4), (0.85, 9.6), (1.1, 10.2), (1.1, 11), (0, 11)], (s * 15.4, t * 15.4, 2), "mahogany", seg=16)
    k.prism(rounded(20, 6.5, 1, 4), 0.3, (0, -15.5, 7.4), "walnut", UP, bevel=0.1)
    k.prism(rounded(7, 2.4, 0.5, 4), 0.2, (0, -15.75, 7.4), "brass_bright", UP, bevel=0.05)
    k.cyl(13.2, 0.9, (0, -1.0, 15.2), "metal_black", seg=56, bevel=0.15)
    k.cyl(13.0, 0.3, (0, -1.0, 15.8), "velvet_green", seg=56)
    k.lathe([(0, 0), (12.4, 0), (12.5, 0.12), (12.4, 0.24)] + [(12.2 - i * 0.5, 0.24 + (0.04 if i % 2 else 0)) for i in range(16)] + [(4.3, 0.26), (0, 0.26)], (0, -1.0, 15.95), "paint_black", seg=56)
    k.cyl(3.6, 0.04, (0, -1.0, 16.23), "paint_red", seg=36)
    k.cyl(0.3, 1.4, (0, -1.0, 16.6), "chrome", seg=12, bevel=0.1)
    k.tube(smooth_curve([(15.6, 2, 7.6), (18.6, 2, 7.6), (20.0, 1.4, 6.6), (20.2, 0.4, 3.6), (20.2, -0.2, 2.6)], 6), 0.45, "steel", 10)
    k.cyl(0.8, 3.6, (22.0, -0.3, 2.6), "ebony", (0, 90, 0), seg=16, bevel=0.3)
    # tone arm, sound box, horn
    k.lathe([(0, 0), (2.6, 0), (2.6, 0.6), (1.7, 1.0), (1.5, 5.5), (0, 5.5)], (11.5, 12.5, 14.5), "brass", seg=24)
    k.tube(smooth_curve([(11.5, 12.5, 20), (10.6, 8.0, 20.4), (8.5, 2.5, 19.6), (6.4, -1.6, 18.0)], 7), [1.3, 1.0, 0.8, 0.75], "brass_bright", 14)
    k.cyl(2.3, 1.0, (5.9, -2.6, 17.9), "chrome", (0, 90, 28), seg=28, bevel=0.15)
    k.tube([(5.9, -2.6, 16.6), (5.8, -2.6, 16.2)], 0.12, "steel", 6)
    spine = np.array(smooth_curve([(11.5, 12.5, 20), (11.6, 14.8, 25), (9.5, 14.0, 31), (4.5, 9.5, 36.5), (-2.5, 2.0, 41), (-8.5, -4.5, 43.5)], 6))
    n = len(spine)
    from mathutils import Vector

    secs = []
    up = Vector((0, 0, 1))
    for i, c in enumerate(spine):
        t = i / (n - 1)
        d = Vector(spine[min(n - 1, i + 1)] - spine[max(0, i - 1)]).normalized()
        a = d.cross(up).normalized() if abs(d.dot(up)) < 0.98 else Vector((1, 0, 0))
        b = d.cross(a)
        rad = 1.4 + 3.2 * t + 13.5 * t**4
        flute = 0.075 * max(0, t - 0.35) / 0.65
        secs.append([tuple(Vector(c) + (a * math.cos(q) + b * math.sin(q)) * rad * (1 + flute * abs(math.sin(q * 5)) - flute)) for q in np.linspace(0, 2 * math.pi, 60, endpoint=False)])
    end = secs[-1]
    ctr = Vector(np.mean(end, 0))
    lip = [tuple(ctr + (Vector(p) - ctr) * 1.12 - d * -0.7) for p in end]
    inner = [[tuple(Vector(np.mean(s, 0)) + (Vector(p) - Vector(np.mean(s, 0))) * 0.94) for p in s] for s in secs[::-1]]
    k.loft(secs + [lip] + inner, "brass_bright", angle=25, cap=False)
    k.decal("serial", 4.0, 1.6, (0, 15.55, 8), (90, 0, 180))
    k.spot("sound", (5.9, -3, 18))
    k.spot("joints", (20.2, 0.5, 4))
    k.spot("maker_mark", (0, -15.9, 7.4))


# ------------------------------------------------------------------ music


@product("easel", 58)
def harmonica(k):
    k.box((10.2, 2.7, 0.75), (0, 0, 1.0), "mahogany", bevel=0.08)
    for s in (-1, 1):
        poly = [(-1.35, 0), (1.35, 0), (1.35, 0.18), (0.9, 0.5), (0.0, 0.72), (-0.9, 0.62), (-1.35, 0.2)]
        k.prism([(x, y * s) for x, y in (poly if s > 0 else poly[::-1])], 10.0, (0, 0, 1.0 + s * 0.38), "chrome", (90, 0, 90), bevel=0.05)
        k.sphere(0.2, (4.65, -0.6, 1.0 + s * 0.95), "steel", (1, 1, 0.5), seg=12, rings=6)
        k.sphere(0.2, (-4.65, -0.6, 1.0 + s * 0.95), "steel", (1, 1, 0.5), seg=12, rings=6)
    for i in range(10):
        k.box((0.52, 0.12, 0.5), ((i - 4.5) * 0.93, -1.33, 1.0), "metal_black", bevel=0.05, seg=1)
    k.prism(rounded(5.4, 0.8, 0.38, 5), 0.06, (0, 0.46, 2.02), "brass_bright", (-13.5, 0, 0), bevel=0.015)
    k.prism(circle(0.3, 20), 0.06, (0, 0.46, 2.04), "paint_red", (-13.5, 0, 0))
    k.spot("surface", (3.4, 0, 2.0))
    k.spot("sound", (0, -1.4, 1.0))
    k.spot("maker_mark", (0, 0.15, 2.0))


@product("none", 0, -22)
def music_box(k):
    k.box((15, 10.5, 5.6), (0, 0, 3.4), "mahogany", bevel=0.25)
    k.box((15.8, 11.3, 0.8), (0, 0, 0.6), "walnut", bevel=0.2)
    for x in (-7, 7):
        for y in (-4.7, 4.7):
            k.sphere(0.5, (x, y, 0.3), "brass_bright", (1, 1, 0.7), seg=14, rings=8)
    k.box((13.6, 9.1, 0.12), (0, 0, 6.2), "velvet_red")
    # the movement: a pinned cylinder and a steel comb on a brass bed
    k.box((11, 6, 0.3), (-0.4, 0, 6.4), "brass", bevel=0.06)
    k.cyl(1.25, 7.0, (-0.8, 0.9, 7.5), "brass_bright", (0, 90, 0), seg=30, bevel=0.08)
    r = np.random.default_rng(5)
    for _ in range(70):
        a, x = r.uniform(0, 2 * math.pi), r.integers(0, 22) * 0.29 - 3.1
        k.cyl(0.05, 0.16, (-0.8 + x, 0.9 + 1.3 * math.cos(a), 7.5 + 1.3 * math.sin(a)), "steel", (math.degrees(a) - 90, 0, 0), seg=5)
    for i in range(22):
        k.box((0.22, 2.6, 0.1), (-3.9 + i * 0.29, -1.75, 7.55), "chrome")
    k.box((7.2, 1.0, 0.9), (-0.85, -3.0, 7.0), "steel", bevel=0.1)
    for x in (-5.0, 3.4):
        k.box((0.5, 2.2, 2.4), (x, 0.9, 7.4), "brass", bevel=0.1)
    k.lathe([(0, -0.15), (1.5, -0.15), (1.5, 0.15), (0, 0.15)], (4.4, 0.9, 7.6), "brass_bright", (0, 90, 0), seg=40, wave=lambda a, z: 0.05 * math.sin(a * 20))
    # crank
    k.cyl(0.28, 1.8, (8.1, 0.9, 4.2), "brass_bright", (0, 90, 0), seg=14)
    k.box((0.3, 0.6, 3.0), (8.9, 0.9, 5.4), "brass_bright", bevel=0.1)
    k.cyl(0.55, 1.5, (9.8, 0.9, 6.7), "ivory", (0, 90, 0), seg=18, bevel=0.15)
    # lid, open
    k.move((0, 5.1, 6.3), (-18, 0, 0))
    k.box((15, 1.0, 10.5), (0, 0.5, 5.3), "mahogany", bevel=0.25)
    k.box((13.4, 0.1, 8.9), (0, -0.03, 5.3), "velvet_green")
    k.prism(smooth2([(0, 2.2), (1.0, 0.7), (2.6, 0), (1.0, -0.7), (0, -2.2), (-1.0, -0.7), (-2.6, 0), (-1.0, 0.7)]), 0.1, (0, 1.04, 5.3), "ivory", UP)
    k.move()
    for x in (-5, 5):
        k.cyl(0.3, 1.6, (x, 5.3, 6.2), "brass_bright", (0, 90, 0), seg=12)
    k.decal("serial", 3.4, 1.35, (0, -5.27, 2.4), UP)
    k.spot("sound", (-0.8, 0.2, 8.8))
    k.spot("joints", (9.2, 0.9, 6.7))
    k.spot("maker_mark", (0, -5.3, 2.4))


def guitar_outline(L, upper, waist, lower, waist_at=0.58, n=14):
    """Right half from the tail (y=0) to the neck joint (y=L), then mirrored."""
    pts = [(0.01, 0, 0), (lower * 0.55, L * 0.015, 0), (lower * 0.93, L * 0.14, 0), (lower, L * 0.27, 0), (lower * 0.88, L * 0.43, 0), (waist, L * waist_at, 0), (upper * 0.93, L * 0.73, 0), (upper, L * 0.83, 0), (upper * 0.82, L * 0.95, 0), (upper * 0.4, L, 0), (0.01, L, 0)]
    half = [(p[0], p[1]) for p in smooth_curve(pts, 4)]
    return half + [(-x, y) for x, y in half[1:-1][::-1]]


def tuner(k, x, y, s, metal="chrome", z=0.0):
    k.cyl(0.32, 1.4, (x, y, z + 1.3), metal, seg=12, bevel=0.05)
    k.cyl(0.55, 0.12, (x, y, z + 0.85), metal, seg=16)
    k.cyl(0.15, 1.9, (x + s * 1.5, y, z - 0.35), metal, (0, 90, 0), seg=8)
    k.sphere(0.72, (x + s * 2.7, y, z - 0.35), metal, (0.8, 1, 0.45), seg=14, rings=8)


def neck_strings(k, y0, y1, w0, w1, z0, z1, n=6, mat="steel"):
    for i in range(n):
        t = i / (n - 1) - 0.5
        k.tube([(t * w0, y0, z0), (t * w1, y1, z1)], 0.075 - 0.007 * i, "brass_bright" if i < 3 and n == 6 else mat, 5)


@product("guitar", 78)
def guitar_acoustic(k):
    L = 50
    body = guitar_outline(L, 14.2, 11.6, 19.6)
    k.prism(body, 9.6, (0, 0, 0), "mahogany", bevel=0.3)
    hole = circle(4.9, 32, 0, 33)
    inner = [(x * 0.985, y * 0.985 + 0.35) for x, y in body]
    k.prism(inner, 0.3, (0, 0, 4.85), "spruce", holes=[hole], grain="y", bevel=0.05)
    k.cyl(4.9, 0.05, (0, 33, 4.72), "ebony", seg=32)
    for r in (5.5, 6.1):
        k.torus(r, 0.13, (0, 33, 5.0), "ebony" if r < 6 else "ivory", seg=48, rseg=6, flat=0.4)
    k.tube([(x, y, 4.75) for x, y in body], 0.3, "ivory", 6, closed=True)
    k.tube([(x, y, -4.7) for x, y in body], 0.3, "ivory", 6, closed=True)
    k.prism([(5.6, 31), (11, 27.5), (11.6, 24.2), (8.0, 22.6), (4.8, 26.6), (4.4, 30)][::-1], 0.08, (0, 0, 5.03), "leather_brown")
    k.prism(smooth2([(-8.2, 15.6), (-3.5, 16.8), (3.5, 16.8), (8.2, 15.6), (8.2, 14.4), (3.6, 13.4), (0, 12.6), (-3.6, 13.4), (-8.2, 14.4)]), 0.9, (0, 0, 5.4), "ebony", bevel=0.15)
    k.box((7.4, 0.35, 0.6), (0, 16.0, 6.0), "ivory", bevel=0.08)
    for i in range(6):
        k.sphere(0.28, ((i - 2.5) * 1.05, 14.6, 5.95), "ivory", seg=10, rings=6)
    # neck, board, frets, head
    k.loft([[(w * math.cos(t), y, 4.6 - d * math.sin(t)) for t in np.linspace(0, math.pi, 12)] for y, w, d in ((49.6, 2.9, 3.4), (56, 2.8, 2.2), (82, 2.3, 1.9), (85, 2.3, 1.9))], "mahogany", grain="y")
    k.loft([[(-w, y, 4.6), (w, y, 4.6), (w, y, 5.35), (w * 0.5, y, 5.5), (-w * 0.5, y, 5.5), (-w, y, 5.35)] for y, w in ((38.4, 3.1), (85, 2.35))], "ebony", grain="y")
    scale = 65.0 * 1.06
    top = 85.0
    for f in range(1, 20):
        y = top - scale * (1 - 2 ** (-f / 12))
        w = np.interp(y, [38.4, 85], [3.05, 2.32])
        k.box((w * 2, 0.16, 0.14), (0, y, 5.52), "chrome", bevel=0.04, seg=1)
        if f in (3, 5, 7, 9, 12, 15):
            yy = y + (scale * (2 ** (-(f - 1) / 12) - 2 ** (-f / 12))) / 2
            for x in ((-1.1, 1.1) if f == 12 else (0,)):
                k.cyl(0.32, 0.05, (x, yy, 5.51), "ivory", seg=14)
    k.box((4.7, 0.5, 0.75), (0, 85.2, 5.4), "ivory", bevel=0.08)
    k.move((0, 85.2, 4.4), (-12, 0, 0))
    k.prism([(-2.5, 0), (2.5, 0), (3.7, 3.4), (3.9, 17.5), (2.6, 18.6), (0, 17.6), (-2.6, 18.6), (-3.9, 17.5), (-3.7, 3.4)], 1.5, (0, 0, 0), "mahogany", bevel=0.2, grain="y")
    k.prism([(-2.4, 0.3), (2.4, 0.3), (3.6, 3.5), (3.75, 17.3), (2.5, 18.3), (0, 17.3), (-2.5, 18.3), (-3.75, 17.3), (-3.6, 3.5)], 0.12, (0, 0, 0.8), "ebony", bevel=0.03)
    k.prism([(-0.9, 0), (0, 1.5), (0.9, 0), (0, -1.5)], 0.06, (0, 15.2, 0.88), "pearl")
    for s in (-1, 1):
        for i in range(3):
            tuner(k, s * 2.4, 5.0 + i * 4.4, s)
    k.move()
    neck_strings(k, 16.0, 85.4, 5.3, 3.7, 6.25, 5.85)
    k.cyl(0.6, 1.2, (0, -0.4, 0), "ebony", UP, seg=16, bevel=0.15)
    k.spot("joints", (0, 50.5, 5.0))
    k.spot("finish_uv", (-11, 14, 5.1))
    k.spot("sound", (0, 33, 5.0))


@product("violin", 78)
def ukulele(k):
    L = 24.5
    body = guitar_outline(L, 6.5, 5.1, 8.8)
    k.prism(body, 5.6, (0, 0, 0), "maple", bevel=0.25)
    k.prism([(x * 0.98, y * 0.985 + 0.2) for x, y in body], 0.24, (0, 0, 2.85), "mahogany", holes=[circle(2.5, 28, 0, 16.4)], grain="y", bevel=0.05)
    k.cyl(2.5, 0.05, (0, 16.4, 2.76), "ebony", seg=28)
    k.torus(2.85, 0.12, (0, 16.4, 2.98), "ivory", seg=40, rseg=6, flat=0.4)
    k.tube([(x, y, 2.78) for x, y in body], 0.2, "ivory", 6, closed=True)
    k.tube([(x, y, -2.75) for x, y in body], 0.2, "ivory", 6, closed=True)
    k.prism(rounded(6.4, 1.5, 0.4, 4), 0.6, (0, 7.4, 3.2), "ebony", bevel=0.12)
    k.box((4.4, 0.25, 0.4), (0, 7.7, 3.6), "ivory", bevel=0.05)
    k.loft([[(w * math.cos(t), y, 2.7 - d * math.sin(t)) for t in np.linspace(0, math.pi, 12)] for y, w, d in ((24.2, 2.0, 2.2), (27, 1.95, 1.5), (43, 1.75, 1.3))], "mahogany", grain="y")
    k.loft([[(-w, y, 2.7), (w, y, 2.7), (w, y, 3.15), (w * 0.5, y, 3.25), (-w * 0.5, y, 3.25), (-w, y, 3.15)] for y, w in ((20.2, 2.1), (43, 1.78))], "ebony", grain="y")
    for f in range(1, 15):
        y = 43 - 35.5 * (1 - 2 ** (-f / 12))
        k.box((float(np.interp(y, [20.2, 43], [2.06, 1.75])) * 2, 0.14, 0.12), (0, y, 3.26), "chrome", bevel=0.03, seg=1)
        if f in (5, 7, 10, 12):
            k.cyl(0.24, 0.05, (0, y + 0.8, 3.25), "pearl", seg=12)
    k.box((3.5, 0.35, 0.5), (0, 43.1, 3.2), "ivory", bevel=0.05)
    k.move((0, 43.1, 2.6), (-11, 0, 0))
    k.prism([(-1.85, 0), (1.85, 0), (2.9, 2.2), (3.1, 9.6), (1.9, 10.6), (0, 9.9), (-1.9, 10.6), (-3.1, 9.6), (-2.9, 2.2)], 1.2, (0, 0, 0), "mahogany", bevel=0.15, grain="y")
    for s in (-1, 1):
        for i in range(2):
            k.cyl(0.26, 1.2, (s * 1.7, 3.8 + i * 3.9, 1.0), "chrome", seg=12, bevel=0.04)
            k.cyl(0.14, 1.6, (s * 3.6, 3.8 + i * 3.9, -0.2), "chrome", (0, 90, 0), seg=8)
            k.sphere(0.6, (s * 4.6, 3.8 + i * 3.9, -0.2), "ivory", (0.8, 1, 0.5), seg=14, rings=8)
    k.move()
    k.prism([(-0.8, 0), (0, 1.3), (0.8, 0), (0, -1.3)], 0.05, (0, 49.0, 2.06), "pearl", (-11, 0, 0))
    for i in range(4):
        t = i / 3 - 0.5
        k.tube([(t * 3.5, 7.7, 3.85), (t * 2.7, 43.2, 3.5)], 0.06, "ivory", 5)
    k.spot("joints", (0, 24.6, 3.0))
    k.spot("maker_mark", (0, 49.0, 2.1))
    k.spot("sound", (0, 16.4, 3.0))


def smooth2(pts, per=4):
    return [(p[0], p[1]) for p in smooth_curve([(x, y, 0) for x, y in pts], per, closed=True)]


@product("guitar", 78)
def guitar_electric(k):
    out = smooth2([(0, 0), (10.5, 1.2), (15.8, 8), (15.0, 17), (11.4, 23), (12.4, 29.5), (15.0, 36.5), (12.2, 39.6), (8.4, 36.4), (4.2, 32.6), (0, 32), (-4.0, 33.5), (-6.4, 38.4), (-10.0, 44.6), (-13.6, 42.6), (-13.8, 34.5), (-11.8, 25), (-14.8, 15), (-15.2, 7.5), (-10, 1.2)], 5)
    k.prism(out, 4.2, (0, 0, 0), "paint_teal", bevel=0.75, seg=4)
    k.prism(smooth2([(-10.6, 36), (-6.2, 31.5), (3.6, 31.0), (7.5, 34), (9.4, 30.5), (8.6, 24), (9.6, 17), (12.2, 11), (10.4, 6.4), (6.8, 8.4), (4.4, 13.8), (-4.6, 14), (-7, 20), (-9.4, 27)]), 0.22, (0, 0, 2.18), "ivory", bevel=0.05)
    for y, r in ((28.3, 0), (22.8, 0), (16.8, -9)):
        k.prism(rounded(7.6, 1.8, 0.85, 6), 0.75, (0, y, 2.55), "plastic_white", (0, 0, r), bevel=0.12)
        for i in range(6):
            t = math.radians(r)
            x = (i - 2.5) * 1.04
            k.cyl(0.24, 0.08, (x * math.cos(t), y + x * math.sin(t), 2.95), "steel", seg=12)
    k.box((8.6, 3.6, 0.5), (0, 11.4, 2.45), "chrome", bevel=0.12)
    for i in range(6):
        k.box((1.0, 2.2, 0.7), ((i - 2.5) * 1.05, 11.6, 3.0), "steel", bevel=0.14)
    k.tube(smooth_curve([(4.6, 12.2, 2.6), (5.6, 13.0, 4.2), (8.0, 17, 5.0), (10.4, 24, 5.2)], 7), 0.24, "chrome", 8)
    k.sphere(0.5, (10.5, 24.4, 5.2), "ivory", (1, 1.6, 1), seg=12, rings=8)
    for x, y in ((8.4, 17.5), (9.0, 13.6), (10.0, 10.0)):
        k.lathe([(0, 0.95), (0.85, 0.9), (0.95, 0.7), (1.05, 0.15), (1.25, 0), (0, 0)], (x, y, 2.28), "plastic_white", seg=24, wave=lambda a, z: 0.03 * math.sin(a * 12))
    k.box((0.25, 1.9, 0.3), (7.6, 21.2, 2.35), "metal_black", (0, 0, 20), bevel=0.05)
    k.box((0.3, 0.4, 0.9), (7.6, 21.5, 2.8), "ivory", (0, 0, 20), bevel=0.08)
    k.loft([[(w * math.cos(t), y, 2.35 - d * math.sin(t)) for t in np.linspace(0, math.pi, 12)] for y, w, d in ((26.0, 2.85, 1.5), (36, 2.8, 2.1), (76, 2.15, 1.8))], "maple", grain="y")
    k.loft([[(-w, y, 2.3), (w, y, 2.3), (w, y, 2.95), (w * 0.5, y, 3.08), (-w * 0.5, y, 3.08), (-w, y, 2.95)] for y, w in ((30.2, 2.85), (76, 2.18))], "ebony", grain="y")
    for f in range(1, 22):
        y = 76 - 64.4 * (1 - 2 ** (-f / 12))
        w = np.interp(y, [30.2, 76], [2.82, 2.16])
        k.box((w * 2, 0.16, 0.12), (0, y, 3.09), "chrome", bevel=0.04, seg=1)
        if f in (3, 5, 7, 9, 12, 15, 17, 19):
            yy = y + 64.4 * (2 ** (-(f - 1) / 12) - 2 ** (-f / 12)) / 2
            for x in ((-1.1, 1.1) if f == 12 else (0,)):
                k.cyl(0.3, 0.05, (x, yy, 3.08), "pearl", seg=14)
    k.box((4.4, 0.4, 0.6), (0, 76.2, 2.95), "ivory", bevel=0.08)
    head = smooth2([(-2.2, 76), (2.2, 76), (3.0, 79), (3.4, 84), (4.6, 88.5), (4.2, 92.4), (1.4, 93.6), (-0.6, 92.0), (-2.4, 88), (-3.4, 80)], 5)
    k.prism(head, 1.5, (0, 0, 1.35), "maple", bevel=0.18, grain="y")
    for i in range(6):
        tuner(k, -2.2 + i * 0.42, 79.2 + i * 2.15, -1, z=1.35)
    k.prism(rounded(4.8, 1.3, 0.5, 4), 0.05, (1.7, 86.0, 2.12), "paint_teal", (0, 0, 72))
    neck_strings(k, 11.6, 76.3, 5.3, 3.5, 3.45, 3.3)
    k.prism(rounded(5.2, 6.4, 0.5, 4), 0.25, (0, 34.0, -2.15), "chrome", bevel=0.06)
    k.decal("serial", 2.8, 1.1, (0, 34.0, -2.29), (0, 180, 0))
    k.cyl(0.6, 0.8, (0, -0.2, 0), "chrome", UP, seg=16, bevel=0.15)
    k.spot("joints", (3.2, 33.2, 2.6))
    k.spot("finish_uv", (-11.0, 10, 2.1))
    k.spot("serial", (0, 34, -2.3))
    k.spot("sound", (0, 22.8, 2.9))


@product("violin", 78)
def violin(k):
    half = [(0.01, 0, 0), (5.6, 0.6, 0), (9.6, 4.6, 0), (10.4, 9.0, 0), (8.6, 13.2, 0), (7.9, 14.0, 0), (6.0, 16.4, 0), (5.6, 19.0, 0), (6.6, 22.0, 0), (7.4, 22.6, 0), (8.4, 27.0, 0), (7.4, 32.0, 0), (4.0, 35.2, 0), (0.01, 35.6, 0)]
    h = [(p[0], p[1]) for p in smooth_curve(half, 4)]
    body = h + [(-x, y) for x, y in h[1:-1][::-1]]
    k.prism([(x * 0.965, y * 0.98 + 0.35) for x, y in body], 3.2, (0, 0, 0), "maple", bevel=0.05)

    def plate(z, s, mat):
        secs = [[(cx + (x - cx) * q, 17.8 + (y - 17.8) * q, z + s * dz) for x, y in body for cx in (0,)] for q, dz in ((1.0, 0), (1.01, 0.22), (0.985, 0.42), (0.86, 0.5), (0.7, 0.95), (0.5, 1.4), (0.25, 1.65), (0.02, 1.72))]
        k.loft(secs, mat, grain="y", angle=60)

    plate(1.6, 1, "maple")
    plate(-1.6, -1, "maple")
    for s in (-1, 1):  # f-holes follow the arch
        pts = [(s * 3.0, 21.6), (s * 3.5, 21.9), (s * 3.75, 21.0), (s * 3.9, 19.0), (s * 4.6, 16.6), (s * 4.85, 15.0), (s * 4.4, 14.3)]
        c = smooth_curve([(x, y, 3.05 - 0.14 * abs(x) - 0.012 * abs(y - 17.8)) for x, y in pts], 5)
        k.tube(c, [0.34, 0.2, 0.28, 0.3, 0.2, 0.32], "ebony", 8, flat=0.3, up=(0, 0, 1)) if False else k.tube(c, [0.3, 0.17, 0.24, 0.26, 0.17, 0.3], "ebony", 8)
    k.loft([[(-1.2, y, z), (1.2, y, z), (1.2, y, z + 0.5), (0, y, z + 0.75), (-1.2, y, z + 0.5)] for y, z in ((33.4, 1.9), (36.0, 2.0))], "maple")
    k.loft([[(w * math.cos(t), y, 2.4 - d * math.sin(t)) for t in np.linspace(0, math.pi, 12)] for y, w, d in ((35.0, 1.7, 3.6), (37.5, 1.45, 1.8), (48.5, 1.2, 1.5))], "maple", grain="y")
    k.loft([[(w * math.cos(t), y, z + d * math.sin(t)) for t in np.linspace(math.pi, 0, 10)] for y, w, z, d in ((21.5, 2.1, 3.9, 0.9), (48.5, 1.2, 2.4, 0.5))], "ebony", grain="y")
    k.box((2.5, 0.35, 0.9), (0, 48.7, 2.75), "ebony", bevel=0.06)
    # peg box and scroll
    k.loft([[(-w, y, z - t), (w, y, z - t), (w, y, z + t), (-w, y, z + t)] for y, z, w, t in ((48.6, 1.9, 1.2, 0.8), (53, 1.6, 1.15, 0.9), (57, 1.3, 0.95, 0.85))], "maple", angle=30)
    spiral = [(0, 57 + (2.0 - 0.13 * a) * math.sin(a) * 0.95 + 0.6, 0.6 + (2.0 - 0.13 * a) * math.cos(a) - 0.7) for a in np.linspace(0.2, 4 * math.pi - 1.4, 40)]
    k.tube(spiral, np.linspace(0.75, 0.38, 6).tolist(), "maple", 10, shape=[(math.cos(t) * 0.8, math.sin(t) * (1.5)) for t in np.linspace(0, 2 * math.pi, 10, endpoint=False)], up=(1, 0, 0)) if False else k.tube(spiral, [0.95, 0.9, 0.8, 0.65, 0.5], "maple", 12)
    for s, y in ((-1, 50.2), (1, 51.8), (-1, 53.4), (1, 55.0)):
        k.cyl(0.3, 4.2, (s * 0.9, y, 1.7), "ebony", (0, 90, 0), seg=10)
        k.sphere(0.8, (s * 3.5, y, 1.7), "ebony", (0.9, 0.45, 1), seg=14, rings=8)
    k.prism([(-2.1, 0), (-1.4, 0), (-0.9, 0.7), (0.9, 0.7), (1.4, 0), (2.1, 0), (1.9, 1.4), (1.7, 2.6), (0, 3.2), (-1.7, 2.6), (-1.9, 1.4)], 0.35, (0, 16.6, 3.1), "maple", UP, bevel=0.05)
    k.loft([[(w * math.cos(t), y, z + 0.5 * math.sin(t)) for t in np.linspace(math.pi, 0, 10)] + [(w * 0.9, y, z - 0.25), (-w * 0.9, y, z - 0.25)] for y, w, z in ((2.0, 1.1, 3.0), (5.5, 1.5, 3.9), (11.5, 2.2, 4.6))], "ebony")
    k.cyl(0.5, 1.0, (0, -0.3, 0), "ebony", UP, seg=14, bevel=0.15)
    k.prism(smooth2([(-6.5, 1.0), (-2.2, 1.4), (-1.8, 5.6), (-5, 7.0), (-8.2, 5.2)]), 0.7, (0, 0, 3.0), "ebony", bevel=0.2)
    for i in range(4):
        x = (i - 1.5)
        k.tube([(x * 0.85, 11.3, 5.0), (x * 1.1, 16.6, 6.35 - 0.09 * x * x), (x * 0.55, 48.8, 3.25)], 0.055, "steel", 5)
    k.decal("serial", 2.8, 1.1, (0, 17.8, -3.35), (0, 180, 0))
    # bow, resting beside the instrument
    k.tube(smooth_curve([(13.5, -2, 0.7), (13.6, 20, 1.1), (13.6, 45, 1.0), (13.5, 66, 0.6)], 5), [0.42, 0.38, 0.3], "walnut", 8)
    k.box((0.18, 63, 0.7), (13.5, 33, -0.35), "ivory", (0, 0, 0))
    k.box((0.9, 4.6, 1.7), (13.5, 3.2, 0.0), "ebony", bevel=0.2)
    k.loft([[(13.5 - w, y, z), (13.5 + w, y, z), (13.5 + w, y, 0.8), (13.5 - w, y, 0.8)] for y, w, z in ((64.4, 0.3, -0.9), (66.6, 0.25, 0.1))], "walnut")
    k.spot("joints", (0, 36, 2.6))
    k.spot("finish_uv", (-5.5, 26, 2.6))
    k.spot("maker_mark", (0, 17.8, -3.3))
    k.spot("sound", (0, 16.6, 6.0))


@product("horn", 0, -20)
def trumpet(k):
    # lies along X with the bell to the left, valves upright
    z, zb = 7.0, 2.6
    lead = [(22, -1.1, z), (4, -1.1, z), (-14, -1.1, z), (-18.4, -1.1, z - 0.7), (-20.2, -1.1, (z + zb) / 2), (-18.4, -1.1, zb + 0.7), (-14, -1.1, zb), (-4.5, -1.1, zb)]
    k.tube(smooth_curve(lead, 7), 0.6, "brass_bright", 14)
    k.lathe([(0.32, 0), (0.45, 1.8), (0.62, 3.4), (0.7, 5.2), (1.25, 6.2), (1.35, 6.8), (1.2, 7.0), (0.75, 6.6), (0.3, 5.6)], (20.5, -1.1, z), "chrome", (0, 90, 0), seg=24)
    out = smooth_curve([(4.5, 1.1, zb), (14, 1.1, zb), (18.5, 1.1, zb + 0.7), (20.3, 1.1, (z + zb) / 2), (18.5, 1.1, z - 0.7), (14, 1.1, z), (4, 1.1, z), (-8, 1.1, z)], 7)
    k.tube(out, [0.6, 0.6, 0.65, 0.7, 0.8], "brass_bright", 14)
    bell = [(0.8, 0), (0.95, 4), (1.2, 8), (1.6, 11.5), (2.4, 14.2), (3.7, 16.2), (5.4, 17.5), (6.1, 17.8), (6.2, 17.95), (6.05, 18.0), (5.3, 17.7), (3.6, 16.5), (2.25, 14.5), (1.4, 11.5), (0.9, 6)]
    k.lathe(bell, (-8, 1.1, z), "brass_bright", (0, -90, 0), seg=48)
    for i in range(3):
        x = -2.6 + i * 3.0
        k.cyl(1.25, 9.6, (x, 0, 5.0), "brass_bright", seg=28, bevel=0.12)
        for zz in (0.4, 9.6):
            k.lathe([(0, -0.5), (1.3, -0.5), (1.4, -0.3), (1.4, 0.3), (1.3, 0.5), (0, 0.5)], (x, 0, zz), "chrome", seg=28, wave=lambda a, z: 0.015 * math.sin(a * 24))
        k.cyl(0.3, 2.2, (x, 0, 11.0), "chrome", seg=12)
        k.cyl(0.95, 0.35, (x, 0, 12.2), "chrome", seg=22, bevel=0.08)
        k.cyl(0.75, 0.12, (x, 0, 12.4), "pearl", seg=20)
        k.lathe([(0, 0), (0.6, 0.05), (0.5, 0.3), (0, 0.4)], (x, 0, -0.1), "chrome", (180, 0, 0), seg=16)
    for x in (-11.5, 10.5):
        for y in (-1.1, 1.1):
            k.cyl(0.24, z - zb - 1, (x, y, (z + zb) / 2), "chrome", seg=10)
            k.cyl(0.72, 0.9, (x, y, z), "chrome", (0, 90, 0), seg=18, bevel=0.08)
            k.cyl(0.72, 0.9, (x, y, zb), "chrome", (0, 90, 0), seg=18, bevel=0.08)
    k.torus(0.95, 0.16, (7.0, -1.1, z + 1.4), "chrome", (90, 0, 0), seg=20, rseg=8)
    k.torus(1.1, 0.16, (-6.4, -1.2, zb + 1.8), "chrome", (90, 0, 0), seg=20, rseg=8)
    k.tube(smooth_curve([(-1.2, -1.4, 5.2), (-0.8, -3.4, 5.2), (0.6, -4.4, 5.2), (1.8, -3.4, 5.2), (1.9, -1.4, 5.2)], 5), 0.42, "brass_bright", 10)
    k.decal("serial", 1.8, 0.72, (0.4, -1.27, 7.6), UP)
    k.spot("surface", (-25, 0, 9))
    k.spot("sound", (0.4, -1, 12.3))
    k.spot("serial", (0.4, -1.3, 7.6))


# ------------------------------------------------------------------ build


def shelf_scale(size):
    """Small things are shown larger on the shelf so they still read on a phone screen."""
    return round(float(min(3, max(1, 0.24 / max(size)))), 3)


def build(name):
    kit.reset()
    k = Kit(name)
    P[name]["build"](k)
    ob = k.join()
    return k, ob


def lod_copy(ob, ratio, suffix):
    lo = ob.copy()
    lo.data = ob.data.copy()
    lo.name = lo.data.name = suffix
    bpy.context.scene.collection.objects.link(lo)
    mod = lo.modifiers.new("d", "DECIMATE")
    mod.ratio = ratio
    with bpy.context.temp_override(object=lo, active_object=lo):
        bpy.ops.object.modifier_apply(modifier="d")
    return lo


def export(name):
    k, ob = build(name)
    tris = triangles(ob)
    ob.name = ob.data.name = f"{name}_LOD0"
    lo = lod_copy(ob, max(0.08, min(1, 1200 / tris)), f"{name}_LOD1")
    export_fbx([ob, lo], ART / "Models" / "Products" / f"{name}.fbx")
    p = P[name]
    return dict(id=name, tris=tris, tris_lod1=triangles(lo), materials=[m.name for m in ob.data.materials], size=[round(float(s), 4) for s in k.size], stand=p["stand"], shelf_scale=shelf_scale(k.size), tilt=p["tilt"], yaw=p["yaw"],
                hotspots=[dict(check=c, position=to_unity(v)) for c, v in k.spots.items()])


def light_scene(target, dist, az=-28, el=24, lens=70, res=256, samples=24, bg=None, ambient=0.45):
    import mathutils

    sc = bpy.context.scene
    sc.render.engine = "CYCLES"
    sc.cycles.samples, sc.cycles.use_denoising, sc.cycles.max_bounces = samples, True, 5
    sc.render.resolution_x = sc.render.resolution_y = res
    sc.render.film_transparent = bg is None
    sc.view_settings.view_transform = "AgX"
    sc.view_settings.look = "AgX - Medium High Contrast"
    w = bpy.data.worlds.new("w")
    sc.world = w
    w.use_nodes = True
    w.node_tree.nodes["Background"].inputs[0].default_value = (0.5, 0.53, 0.6, 1)
    w.node_tree.nodes["Background"].inputs[1].default_value = ambient
    t = mathutils.Vector(target)

    def area(pos, size, power, color):
        l = bpy.data.lights.new("a", "AREA")
        l.size, l.energy, l.color = size * dist, power * dist * dist, color
        o = bpy.data.objects.new("a", l)
        o.location = t + mathutils.Vector(pos) * dist
        o.rotation_euler = (t - o.location).to_track_quat("-Z", "Y").to_euler()
        sc.collection.objects.link(o)

    area((-1.0, -0.9, 1.3), 0.9, 34, (1, 0.93, 0.83))
    area((1.3, -0.5, 0.5), 0.7, 11, (0.8, 0.9, 1))
    area((0.4, 1.2, 1.0), 0.8, 26, (1, 0.97, 0.92))
    cam = bpy.data.objects.new("c", bpy.data.cameras.new("c"))
    a, e = math.radians(az), math.radians(el)
    cam.location = t + mathutils.Vector((math.sin(a) * math.cos(e), -math.cos(a) * math.cos(e), math.sin(e))) * dist
    cam.rotation_euler = (t - cam.location).to_track_quat("-Z", "Y").to_euler()
    cam.data.lens = lens
    cam.data.clip_start = 0.001
    sc.collection.objects.link(cam)
    sc.camera = cam


def render(name, path, res=256, samples=24, bg=None):
    k, ob = build(name)
    p = P[name]
    if p["tilt"]:
        ob.rotation_euler = (math.radians(p["tilt"]), 0, 0)
    bpy.context.view_layer.update()
    pts = np.array([ob.matrix_world @ v.co for v in ob.data.vertices])
    c = (pts.min(0) + pts.max(0)) / 2
    rad = np.linalg.norm(pts - c, axis=1).max()
    light_scene(c, rad * 4.15, res=res, samples=samples, bg=bg)
    bpy.context.scene.render.filepath = str(path)
    bpy.ops.render.render(write_still=True)


def _job(a):
    return globals()[a[0]](*a[1:])


if __name__ == "__main__":
    cmd = sys.argv[1] if len(sys.argv) > 1 else "export"
    names = sys.argv[2:] or list(P)
    want = {p["id"]: p["checks"] for p in json.loads((ART.parent / "Resources/Config/economy.json").read_text())["products"]}
    if cmd == "sheet":
        out = BUILD / "sheet"
        out.mkdir(parents=True, exist_ok=True)
        with ProcessPoolExecutor(4) as ex:
            list(ex.map(_job, [("render", n, out / f"{n}.png", 300, 20) for n in names]))
        from PIL import Image

        cols = 7
        W = Image.new("RGB", (cols * 300, math.ceil(len(names) / cols) * 300), "#3a3f3c")
        for i, n in enumerate(names):
            im = Image.open(out / f"{n}.png")
            W.paste(im, (i % cols * 300, i // cols * 300), im)
        W.save(BUILD / "products.png")
    else:
        assert set(want) == set(P), set(want) ^ set(P)
        with ProcessPoolExecutor(4) as ex:
            rows = list(ex.map(_job, [("export", n) for n in names]))
        for r in rows:
            missing = set(want[r["id"]]) - {h["check"] for h in r["hotspots"]}
            assert not missing, (r["id"], missing)
            r["hotspots"] = [h for h in r["hotspots"] if h["check"] in want[r["id"]]]
            print(f"{r['id']:20} {r['tris']:6} {r['tris_lod1']:5} mats {len(r['materials'])}  {r['size']}")
        (ART / "Data" / "products.json").write_text(json.dumps({"products": rows}, indent=1) + "\n")
