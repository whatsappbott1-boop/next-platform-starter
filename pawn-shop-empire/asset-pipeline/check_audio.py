"""Measures every sound: peak, loudness, silence at the start and the jump at the loop point of looping files."""

import subprocess
import sys

import numpy as np

from common import ART

LOOPS = {"music_shop", "music_menu", "music_deal", "ambience_shop"}
bad = 0
for f in sorted((ART.parent / "Audio").glob("*.ogg")):
    ch = 2 if b"2" in subprocess.run(["ffprobe", "-v", "error", "-show_entries", "stream=channels", "-of", "csv=p=0", str(f)], capture_output=True).stdout else 1
    x = np.frombuffer(subprocess.run(["ffmpeg", "-loglevel", "error", "-i", str(f), "-f", "f32le", "-"], capture_output=True, check=True).stdout, "<f4").reshape(-1, ch)
    m = x.mean(1)
    rms = 20 * np.log10(np.sqrt((m**2).mean()) + 1e-9)
    peak = np.abs(x).max()
    lead = np.argmax(np.abs(m) > 0.02 * peak) / 44.1
    X = np.abs(np.fft.rfft(m)) ** 2
    cen = (X * np.fft.rfftfreq(len(m), 1 / 44100)).sum() / X.sum()
    note = ""
    if f.stem in LOOPS:
        jump = np.abs(x[0] - x[-1]).max() / max(np.abs(np.diff(x, axis=0)).max(), 1e-9)
        note = f"seam {jump:.2f} of largest step"
        bad += jump > 1.0
    bad += peak > 0.999 or (lead > 60 and f.stem not in LOOPS)
    print(f"{f.stem:18s} {len(m) / 44100:6.2f}s ch{ch} peak {peak:.2f} rms {rms:6.1f} dB lead {lead:5.1f} ms centroid {cen:6.0f} Hz {note}")
print("problems:", bad)
sys.exit(bad > 0)
