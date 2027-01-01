#!/usr/bin/env python3
"""Gives every file and folder below unity/Assets a .meta with an id made from its path, so that references survive a fresh clone.
Existing .meta files are left alone; those without an owner are reported. Import settings are not in here: Editor/ImportRules.cs sets them.
    tools/metas.py [--check]"""

import hashlib
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent / "unity"
missing, stray = [], []
for p in sorted((ROOT / "Assets").rglob("*")):
    if p.name.startswith(".") or any(q.suffix == ".androidlib" for q in p.parents):  # a plugin folder is one asset to Unity, and Gradle refuses foreign files
        continue
    if p.suffix == ".meta":
        if not p.with_suffix("").exists():
            stray.append(p)
        continue
    meta = p.with_name(p.name + ".meta")
    if meta.exists():
        continue
    missing.append(meta)
    if "--check" not in sys.argv:
        rel = p.relative_to(ROOT).as_posix()
        folder = "folderAsset: yes\n" if p.is_dir() else ""
        meta.write_text(f"fileFormatVersion: 2\nguid: {hashlib.md5(('pawn-shop-empire:' + rel).encode()).hexdigest()}\n{folder}")
print(f"{len(missing)} {'missing' if '--check' in sys.argv else 'written'}, {len(stray)} without an owner")
for s in stray:
    print("  stray:", s.relative_to(ROOT))
sys.exit(bool(stray or ("--check" in sys.argv and missing)))
