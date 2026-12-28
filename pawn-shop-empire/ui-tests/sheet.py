"""Puts several previews side by side: python3 ui-tests/sheet.py out.png name name ..."""
import sys
from pathlib import Path
from PIL import Image
out = Path(__file__).resolve().parent / "out"
im = [Image.open(out / f"{n}.png") for n in sys.argv[2:]]
w, h = im[0].size
cols = 5 if h > w else 2
sheet = Image.new("RGB", (cols * (w + 10), -(-len(im) // cols) * (h + 10)))
for i, x in enumerate(im):
    sheet.paste(x, (i % cols * (w + 10), i // cols * (h + 10)))
sheet.save(sys.argv[1])
