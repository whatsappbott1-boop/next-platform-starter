#!/usr/bin/env python3
"""Checks the lengths that both stores allow: the number in brackets behind each heading."""

import re
import sys
from pathlib import Path

bad = 0
for f in sorted((Path(__file__).parent / "listing").glob("*.md")):
    for head, limit, body in re.findall(r"^## (.+?) \((\d+)\)\n(.*?)(?=\n## |\Z)", f.read_text(encoding="utf-8"), re.S | re.M):
        n = len(body.strip())
        if n > int(limit):
            bad += 1
            print(f"{f.name}: {head}: {n} characters, {limit} allowed")
print("too long:", bad)
sys.exit(bool(bad))
