"""All sound, synthesised here: a four-part music bed, shop ambience and the effect set. Writes Ogg Vorbis."""

import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor

import numpy as np

from common import ART

SR = 44100
OUT = ART.parent / "Audio"
rng = np.random.default_rng(5)


def t_(d):
    return np.arange(int(d * SR)) / SR


def env(n, a=0.005, d=0.3, curve=4.0):
    t = np.arange(n) / SR
    return np.minimum(1, t / max(a, 1e-4)) * np.exp(-curve * np.maximum(0, t - a) / d)


def lp(x, fc, order=2):
    """Zero-phase low pass in the frequency domain."""
    X = np.fft.rfft(x, axis=0)
    f = np.fft.rfftfreq(len(x), 1 / SR)
    g = 1 / np.sqrt(1 + (f / fc) ** (2 * order))
    return np.fft.irfft(X * (g if x.ndim == 1 else g[:, None]), len(x), axis=0)


def hp(x, fc, order=2):
    return x - lp(x, fc, order)


def noise(d, seed=None):
    return (np.random.default_rng(seed) if seed is not None else rng).standard_normal(int(d * SR))


def modes(d, freqs, amps, decays, a=0.0008):
    """Struck object: a sum of decaying partials."""
    t = t_(d)
    return sum(g * np.sin(2 * np.pi * f * t + i) * np.exp(-t / k) for i, (f, g, k) in enumerate(zip(freqs, amps, decays))) * np.minimum(1, t / a)


def put(buf, x, at, gain=1.0, pan=0.0):
    i = int(at * SR)
    n = min(len(x), len(buf) - i)
    if n <= 0:
        return
    if buf.ndim == 1:
        buf[i : i + n] += x[:n] * gain
    else:
        l, r = np.cos((pan + 1) * np.pi / 4), np.sin((pan + 1) * np.pi / 4)
        y = x[:n] if x.ndim == 2 else np.stack([x[:n] * l, x[:n] * r], 1)
        buf[i : i + n] += y * gain


def mix(*parts):
    """Adds sounds of different lengths."""
    y = np.zeros(max(len(p) for p in parts))
    for p in parts:
        y[: len(p)] += p
    return y


def reverb(x, d=1.4, wetness=0.2, bright=4500, loop=False):
    n = int(d * SR)
    ir = np.random.default_rng(9).standard_normal((n, 2)) * np.exp(-5.5 * np.arange(n) / n)[:, None]
    ir = lp(ir, bright)
    ir /= np.sqrt((ir**2).sum(0))
    y = x if x.ndim == 2 else np.stack([x, x], 1)
    m = len(y) if loop else len(y) + n
    wet = np.fft.irfft(np.fft.rfft(y, m, axis=0) * np.fft.rfft(ir, m, axis=0), m, axis=0)
    dry = np.zeros_like(wet)
    dry[: len(y)] = y
    return dry * (1 - wetness) + wet * wetness


def save(name, x, peak=0.85, music=False, fade=True):
    x = np.asarray(x, float)
    x = x - x.mean(0)
    if fade:
        n = min(len(x) // 8, int(0.02 * SR))
        r = np.linspace(1, 0, n)
        x[-n:] = x[-n:] * (r if x.ndim == 1 else r[:, None])
    x = x / np.abs(x).max() * peak
    OUT.mkdir(parents=True, exist_ok=True)
    ch = 1 if x.ndim == 1 else 2
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-f", "f32le", "-ar", str(SR), "-ac", str(ch), "-i", "-", "-c:a", "libvorbis", "-q:a", "4" if music else "3", str(OUT / f"{name}.ogg")], input=x.astype("<f4").tobytes(), check=True)


# ------------------------------------------------------------------ instruments


def midi(n):
    return 440 * 2 ** ((n - 69) / 12)


def epiano(n, d, vel=0.7):
    """Electric piano: a sine carrier with a decaying bell-like modulator."""
    f, t = midi(n), t_(d + 0.5)
    mod = np.sin(2 * np.pi * f * 14 * t) * 0.35 * vel * np.exp(-t * 14) + np.sin(2 * np.pi * f * t) * 1.1 * vel * np.exp(-t * 1.8)
    y = np.sin(2 * np.pi * f * t + mod) * np.exp(-t * (0.8 + n / 90)) + 0.12 * np.sin(2 * np.pi * 2 * f * t) * np.exp(-t * 3)
    y *= np.minimum(1, t / 0.004) * np.clip((d + 0.35 - t) / 0.35, 0, 1)
    return y * vel * (1 + 0.10 * np.sin(2 * np.pi * 4.6 * t))


def bass(n, d, vel=0.8):
    f, t = midi(n), t_(d + 0.12)
    y = np.sin(2 * np.pi * f * t) + 0.8 * np.sin(4 * np.pi * f * t + 0.3) * np.exp(-t * 3) + 0.5 * np.sin(6 * np.pi * f * t) * np.exp(-t * 4) + 0.25 * np.sin(8 * np.pi * f * t) * np.exp(-t * 6)
    y += 0.25 * lp(np.random.default_rng(n).standard_normal(len(t)), 900) * np.exp(-t * 90)
    return y * vel * np.exp(-t * 1.6) * np.minimum(1, t / 0.006) * np.clip((d + 0.1 - t) / 0.1, 0, 1)


def pluck(n, d, vel=0.6):
    """Karplus-Strong string, computed per period block."""
    f = midi(n)
    p = int(round(SR / f))
    m = int((d + 0.4) * SR)
    seed = lp(np.random.default_rng(n * 7).uniform(-1, 1, p * 4), 3200)[:p]
    out = np.zeros(m + p)
    out[:p] = seed
    for i in range(p, m, p):
        prev = out[i - p : i]
        out[i : i + p] = 0.996 * 0.5 * (prev + np.roll(prev, 1))[: len(out[i : i + p])]
    y = out[:m]
    return y * vel * np.clip((m / SR - t_(m / SR)[:m]) / 0.3, 0, 1)


def brush(d=0.22, bright=5200, seed=1):
    x = noise(d, seed)
    return hp(lp(x, bright), 1400) * env(len(x), 0.012, d, 5) * 0.5


def ride(seed=2):
    d = 0.9
    fr = np.array([3121, 4177, 5233, 6011, 7393, 8461])
    return (modes(d, fr, [0.3, 0.26, 0.22, 0.2, 0.16, 0.12], [0.25, 0.22, 0.2, 0.16, 0.12, 0.1]) + 0.25 * hp(noise(d, seed), 6000) * env(int(d * SR), 0.001, 0.12)) * 0.35


def kick():
    t = t_(0.28)
    return np.sin(2 * np.pi * (46 * t + 38 * (1 - np.exp(-t * 34)) / 34)) * np.exp(-t * 15)


# ------------------------------------------------------------------ music: a relaxed swing tune, 32 bars, loops seamlessly


def music(name, bpm, chords, lead, seed, drums=True, warm=5200):
    r = np.random.default_rng(seed)
    beat = 60 / bpm
    bars = len(chords)
    total = bars * 4 * beat
    n = int(round(total * SR))
    buf = np.zeros((n + int(3 * SR), 2))
    swing = lambda e: (e // 2) * beat + (beat * 0.64 if e % 2 else 0)  # noqa: E731  (eighth-note index)
    for b, (root, notes) in enumerate(chords):
        at = b * 4 * beat
        nxt = chords[(b + 1) % bars][0]
        walk = [root, notes[1] - 24 if notes[1] - 24 > root else root + 7, root + 7, nxt + (1 if r.random() < 0.5 else -1)]
        for q, m in enumerate(walk):
            put(buf, bass(m, beat * 0.92, 0.62 + 0.12 * (q == 0)), at + q * beat + r.uniform(0, 0.006), 0.27, -0.08)
        for e, dur in (((0, 1.4), (3, 1.0)), ((1, 1.2), (4, 1.6)), ((0, 2.4), (6, 0.6)), ((3, 1.0), (6, 1.2)))[(b + seed) % 4]:
            for i, m in enumerate(notes):
                put(buf, epiano(m, dur * beat, 0.42 + 0.05 * i), at + swing(e) + 0.004 * i + r.uniform(0, 0.008), 0.34, 0.30 - 0.12 * i)
        if drums:
            for q in range(4):
                put(buf, ride(q), at + q * beat, 0.16 if q % 2 else 0.12, 0.35)
                if q % 2:
                    put(buf, ride(q + 7), at + swing(q * 2 + 1), 0.08, 0.35)
                    put(buf, brush(0.24, 5200, q), at + q * beat, 0.30, -0.25)
                put(buf, brush(0.42, 2600, q + 20), at + q * beat, 0.10, -0.25)
            put(buf, kick(), at, 0.38)
            put(buf, kick(), at + 2 * beat, 0.26)
        if lead and b % 8 not in (3, 7) and b >= bars // 4:  # the tune rests at phrase ends
            scale = sorted({(x % 12) + 72 for x in notes} | {((notes[0] + 2) % 12) + 72, ((notes[2] + 2) % 12) + 72})
            pos = r.integers(1, len(scale) - 1)
            for e in (0, 2, 3, 5, 6)[: r.integers(3, 6)]:
                pos = int(np.clip(pos + r.integers(-2, 3), 0, len(scale) - 1))
                put(buf, lead(scale[pos], beat * r.choice([0.6, 1.0, 1.4]), r.uniform(0.35, 0.6)), at + swing(e) + r.uniform(0, 0.012), 0.46, -0.35)
    tail = buf[n:].copy()
    buf = buf[:n]
    buf[: len(tail)] += tail  # ringing notes carry over the loop point
    buf = hp(buf, 75)  # phone speakers cannot play what is below this
    buf = reverb(buf, 1.6, 0.16, 3800, loop=True)
    buf = np.tanh(lp(np.concatenate([buf, buf]), warm)[n // 2 : n // 2 + n] * 1.5)
    buf = np.roll(buf, n // 2, axis=0)
    save(name, buf, 0.8, True, fade=False)
    return total


C = dict(  # bass note, voicing
    Fmaj9=(41, (57, 60, 64, 67)), Dm9=(38, (53, 57, 60, 64)), Gm9=(43, (58, 62, 65, 69)), C13=(36, (58, 62, 64, 69)), Am7=(45, (55, 60, 64, 67)), D7=(38, (54, 60, 64, 69)), Bbmaj7=(46, (57, 62, 65, 69)), Bbm6=(46, (55, 61, 65, 67)), A7=(45, (55, 61, 64, 70)),
    Ebmaj9=(39, (55, 58, 62, 65)), Cm9=(36, (51, 55, 58, 62)), Abmaj7=(44, (55, 60, 63, 67)), Fm9=(41, (56, 60, 63, 67)), Bb13=(46, (56, 60, 62, 67)), G7=(43, (53, 59, 63, 68)),
)  # fmt: skip
SHOP = "Fmaj9 Dm9 Gm9 C13 Am7 D7 Gm9 C13 Fmaj9 Dm9 Gm9 C13 Bbmaj7 Bbm6 Am7 D7 Bbmaj7 Bbm6 Am7 D7 Gm9 A7 Dm9 Dm9 Gm9 C13 Am7 D7 Gm9 C13 Fmaj9 C13".split()
MENU = "Ebmaj9 Cm9 Fm9 Bb13 Ebmaj9 Cm9 Abmaj7 Bb13 Abmaj7 G7 Cm9 Cm9 Fm9 Bb13 Ebmaj9 Bb13".split()
DEAL = "Dm9 Dm9 Gm9 A7 Dm9 Dm9 Bbmaj7 A7".split()


# ------------------------------------------------------------------ ambience and effects


def ambience():
    d = 24.0
    n = int(d * SR)
    x = np.stack([noise(d, 31), noise(d, 32)], 1)
    air = lp(x, 190) * 1.0 + hp(lp(x, 900), 300) * 0.05
    hum = 0.010 * np.sin(2 * np.pi * 100 * t_(d))[:, None]
    buf = air * 0.10 + hum
    for k in range(5):  # passing cars, muffled by the shop window
        at, ln = 1 + k * 4.6, 5.0
        t = t_(ln)
        car = lp(noise(ln, 50 + k), 420) * np.exp(-(((t - ln / 2) / 1.0) ** 2))
        i = np.arange(int(at * SR), int(at * SR) + len(car)) % n
        pan = np.linspace(-0.6, 0.6, len(car)) * (1 if k % 2 else -1)
        buf[i] += np.stack([car * (1 - pan), car * (1 + pan)], 1) * 0.10
    for s in range(24):  # wall clock
        tick = modes(0.05, [2300 if s % 2 else 2000, 4100], [0.5, 0.3], [0.006, 0.004]) + 0.0
        put(buf, tick, s + 0.31, 0.10, 0.5)
    save("ambience_shop", buf, 0.5, True, fade=False)


def bell_ding(f=2093, d=1.4):
    return modes(d, [f, f * 2.0, f * 2.76, f * 5.4], [1, 0.35, 0.4, 0.15], [0.42, 0.3, 0.2, 0.08])


def effects():
    S = {}
    S["ui_tap"] = modes(0.09, [820, 1640, 2900], [0.7, 0.25, 0.12], [0.018, 0.010, 0.005])
    S["ui_back"] = modes(0.11, [560, 1120], [0.7, 0.2], [0.022, 0.012])
    x = np.zeros(int(0.22 * SR))
    put(x, modes(0.1, [330, 660], [0.8, 0.3], [0.03, 0.02]), 0)
    put(x, modes(0.12, [262, 524], [0.8, 0.3], [0.04, 0.02]), 0.085)
    S["ui_error"] = x
    sw = hp(lp(noise(0.28, 4), 3800), 500)
    S["ui_panel"] = sw * np.sin(np.pi * np.linspace(0, 1, len(sw))) ** 2 * 0.5

    x = np.zeros(int(2.2 * SR))  # shop door bell: a small brass bell bouncing on its spring
    for k, at in enumerate((0.0, 0.13, 0.25, 0.41, 0.62, 0.9)):
        put(x, bell_ding(2350 + 60 * (k % 2), 1.3), at, 0.9 * 0.68**k)
    S["door_bell"] = reverb(x, 0.9, 0.18)
    cr = np.zeros(int(0.7 * SR))
    put(cr, lp(noise(0.12, 8), 500) * env(int(0.12 * SR), 0.002, 0.05), 0.30, 2.2)
    put(cr, modes(0.2, [130, 212, 340], [1, 0.6, 0.3], [0.05, 0.04, 0.02]), 0.30, 1.0)
    fr = t_(0.28)
    put(cr, lp(np.sign(np.sin(2 * np.pi * (28 + 30 * fr) * fr)), 1500) * np.sin(np.pi * fr / 0.28), 0.0, 0.16)
    S["door_close"] = cr
    for i in range(3):
        d = 0.16
        S[f"step_{i + 1}"] = lp(noise(d, 60 + i), 650 + 80 * i) * env(int(d * SR), 0.003, 0.045, 5) + 0.35 * modes(d, [95 + 9 * i, 180], [1, 0.4], [0.03, 0.02])

    x = np.zeros(int(1.5 * SR))  # cash register: key clunk, bell, drawer
    put(x, lp(noise(0.06, 9), 2600) * env(int(0.06 * SR), 0.001, 0.02), 0, 0.9)
    put(x, modes(0.1, [180, 420, 900], [1, 0.6, 0.4], [0.02, 0.015, 0.008]), 0.0, 0.6)
    put(x, bell_ding(1568, 1.2), 0.09, 0.8)
    put(x, bell_ding(1976, 1.2), 0.10, 0.4)
    dr = lp(noise(0.24, 11), 1800) * np.linspace(0.2, 1, int(0.24 * SR)) ** 2
    put(x, dr, 0.16, 0.35)
    put(x, modes(0.2, [110, 240, 520], [1, 0.7, 0.3], [0.05, 0.03, 0.015]), 0.40, 0.9)
    for k in range(9):
        put(x, modes(0.2, [rng.uniform(3200, 6400), rng.uniform(6500, 9000)], [0.5, 0.3], [0.03, 0.02]), 0.42 + rng.uniform(0, 0.22), 0.16)
    S["cash_register"] = x
    x = np.zeros(int(0.7 * SR))
    for k in range(6):
        put(x, modes(0.35, [2637 * (1 + 0.09 * k), 5300 * (1 + 0.07 * k), 7900], [0.7, 0.4, 0.2], [0.07, 0.05, 0.03]), k * 0.045 + rng.uniform(0, 0.01), 0.7)
    S["coins"] = x
    x = np.zeros(int(0.6 * SR))
    for k in range(7):
        d = 0.05
        put(x, hp(lp(noise(d, 70 + k), 7000), 1500) * np.sin(np.pi * np.linspace(0, 1, int(d * SR))) ** 2, k * 0.062, 0.7)
    S["cash_count"] = x
    x = np.zeros(int(1.0 * SR))
    for k, m in enumerate((88, 93, 100)):
        put(x, modes(0.8, [midi(m), midi(m) * 2.01, midi(m) * 3.9], [0.8, 0.35, 0.18], [0.24, 0.14, 0.06]), k * 0.07, 0.8)
    S["gems"] = reverb(x, 0.8, 0.22)

    d = 0.35
    S["item_place"] = lp(noise(d, 14), 900) * env(int(d * SR), 0.002, 0.05, 5) + 0.8 * modes(d, [150, 310, 620], [1, 0.5, 0.2], [0.05, 0.03, 0.015])
    d = 0.26
    S["item_pick"] = hp(lp(noise(d, 15), 3600), 400) * np.sin(np.pi * np.linspace(0, 1, int(d * SR))) ** 2 * 0.6
    x = np.zeros(int(0.8 * SR))
    for k in range(5):
        put(x, modes(0.05, [2800, 5100], [0.5, 0.3], [0.006, 0.003]), 0.1 * k)
    put(x, modes(0.35, [1318, 2637], [0.6, 0.25], [0.12, 0.08]), 0.5, 0.7)
    S["inspect"] = x
    x = np.zeros(int(0.9 * SR))
    put(x, modes(0.8, [1046, 2093, 3140], [0.8, 0.3, 0.12], [0.22, 0.14, 0.08]), 0)
    put(x, modes(0.8, [1396, 2793, 4186], [0.8, 0.3, 0.12], [0.26, 0.16, 0.08]), 0.09)
    S["check_good"] = reverb(x, 0.7, 0.15)
    x = np.zeros(int(0.8 * SR))
    put(x, modes(0.5, [466, 932, 1400], [0.8, 0.35, 0.15], [0.13, 0.08, 0.05]), 0)
    put(x, modes(0.6, [349, 698, 1050], [0.9, 0.35, 0.15], [0.18, 0.1, 0.05]), 0.14)
    S["check_bad"] = reverb(x, 0.6, 0.12)

    def arp(notes, step, hold=0.7, inst=epiano, wetness=0.2, vel=0.7):
        x = np.zeros((int((step * len(notes) + hold + 0.8) * SR), 2))
        for k, m in enumerate(notes):
            for mm in m if isinstance(m, tuple) else (m,):
                put(x, inst(mm, hold, vel), k * step, 0.5, -0.3 + 0.6 * k / max(1, len(notes) - 1))
        return reverb(x, 1.2, wetness)

    S["deal_success"] = arp([65, 69, 72, (77, 81)], 0.085, 0.6)
    S["deal_fail"] = arp([(62, 65), (60, 63), (55, 58)], 0.17, 0.5, vel=0.55)
    S["offer_accept"] = arp([(72, 76)], 0.1, 0.35)
    S["offer_counter"] = arp([67, 65], 0.1, 0.28, vel=0.5)
    S["fake_alert"] = arp([(58, 64), (58, 64)], 0.16, 0.3, vel=0.8)
    lv = arp([60, 64, 67, 72, (76, 79, 84)], 0.11, 1.1, vel=0.8)
    for k in range(14):
        put(lv, modes(0.4, [rng.uniform(4000, 8000)], [0.5], [0.09]), 0.5 + k * 0.05, 0.05, rng.uniform(-0.8, 0.8))
    S["level_up"] = lv
    S["achievement"] = arp([67, 71, 74, (79, 83)], 0.09, 0.9, lambda n, d, v: mix(pluck(n, d, v) * 1.4, epiano(n, d, v) * 0.6))
    S["reward"] = arp([72, 76, 79], 0.07, 0.5, lambda n, d, v: mix(bell_ding(midi(n + 12), d + 0.4) * 0.5, epiano(n, d, v) * 0.6))
    x = np.zeros(int(0.8 * SR))
    for k in range(3):
        put(x, lp(noise(0.05, 90 + k), 1700) * env(int(0.05 * SR), 0.001, 0.02), k * 0.16, 1.0)
        put(x, modes(0.09, [240 + 20 * k, 610], [0.9, 0.4], [0.02, 0.012]), k * 0.16, 0.8)
    put(x, modes(0.3, [130, 260, 520], [1, 0.5, 0.2], [0.06, 0.04, 0.02]), 0.5, 1.1)
    S["upgrade"] = x
    x = np.zeros(int(0.32 * SR))
    put(x, modes(0.1, [1900, 3700], [0.6, 0.3], [0.006, 0.004]), 0)
    put(x, modes(0.2, [900, 1700], [0.6, 0.3], [0.03, 0.015]), 0.02, 0.5)
    S["tag"] = x

    # wordless voices: a buzz source through formants, two registers with four moods each
    def voice(f0, contour, formants, d, breath=0.05, seed=0):
        t = t_(d)
        k = np.linspace(0, 1, len(t))
        f = f0 * np.interp(k, np.linspace(0, 1, len(contour)), contour) * (1 + 0.012 * np.sin(2 * np.pi * 5.3 * t))
        ph = 2 * np.pi * np.cumsum(f) / SR
        src = sum(np.sin(h * ph) / h**1.15 for h in range(1, 26)) + breath * noise(d, seed)
        X, fr = np.fft.rfft(src), np.fft.rfftfreq(len(src), 1 / SR)
        g = sum(a / (1 + ((fr - c) / w) ** 2) for c, w, a in formants)
        y = np.fft.irfft(X * g, len(src))
        return y * np.interp(k, [0, 0.08, 0.7, 1], [0, 1, 0.8, 0])

    AH = lambda s: [(700 * s, 110, 1.0), (1150 * s, 130, 0.5), (2500 * s, 200, 0.18)]  # noqa: E731
    HM = lambda s: [(280 * s, 70, 1.0), (900 * s, 150, 0.10), (2200 * s, 200, 0.03)]  # noqa: E731
    EH = lambda s: [(530 * s, 90, 1.0), (1750 * s, 140, 0.4), (2450 * s, 200, 0.18)]  # noqa: E731
    for who, f0, s in (("m", 112, 1.0), ("f", 205, 1.16)):
        S[f"voice_{who}_hello"] = np.concatenate([voice(f0, [1.05, 1.18], EH(s), 0.16, seed=1), voice(f0, [1.25, 1.0, 0.92], AH(s), 0.26, seed=2)])
        S[f"voice_{who}_think"] = voice(f0, [0.95, 0.9, 1.0, 0.92], HM(s), 0.62, 0.02, 3)
        S[f"voice_{who}_yes"] = np.concatenate([voice(f0, [1.0, 1.1], HM(s), 0.15, 0.02, 4), voice(f0, [1.3, 1.15, 0.95], AH(s), 0.24, seed=5)])
        S[f"voice_{who}_no"] = np.concatenate([voice(f0, [1.12, 1.02], EH(s), 0.17, seed=6), voice(f0, [0.98, 0.82], HM(s), 0.26, 0.03, 7)])
    return S


if __name__ == "__main__":
    fx = effects()
    jobs = [lambda k=k, v=v: save(k, v, 0.55 if k.startswith("voice") else 0.8) for k, v in fx.items()]
    jobs += [ambience, lambda: print("shop", music("music_shop", 92, [C[c] for c in SHOP], epiano, 3)), lambda: print("menu", music("music_menu", 76, [C[c] for c in MENU], pluck, 8, True, 4600)), lambda: print("deal", music("music_deal", 104, [C[c] for c in DEAL] * 2, None, 5))]
    with ThreadPoolExecutor(4) as ex:
        for f in [ex.submit(j) for j in jobs]:
            f.result()
    print(len(list(OUT.glob("*.ogg"))), "files", sum(f.stat().st_size for f in OUT.glob("*.ogg")) // 1024, "KB")
