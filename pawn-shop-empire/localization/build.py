"""Turns strings.txt into the per-language JSON files the game loads, and refuses gaps or mismatched placeholders."""

import json
import re
import sys
from pathlib import Path

root = Path(__file__).resolve().parent
out = root.parent / "unity/Assets/PawnShopEmpire/Resources/Localization"
langs = ("en", "de", "tr")
tables = {l: {} for l in langs}
problems = []
for n, line in enumerate((root / "strings.txt").read_text(encoding="utf-8").splitlines(), 1):
    if not line or line.startswith("#"):
        continue
    key, *texts = line.split("|")
    if len(texts) != 3 or not all(t.strip() for t in texts):
        problems.append(f"line {n}: {key} needs three texts")
        continue
    if key in tables["en"]:
        problems.append(f"line {n}: {key} is there twice")
    holes = [sorted(set(re.findall(r"\{(\d+)\}", t))) for t in texts]
    if holes.count(holes[0]) != 3:
        problems.append(f"line {n}: {key} placeholders differ {holes}")
    for l, t in zip(langs, texts):
        tables[l][key] = t.strip()
if problems:
    sys.exit("\n".join(problems))
out.mkdir(parents=True, exist_ok=True)
for l in langs:
    (out / f"{l}.json").write_text(json.dumps(tables[l], ensure_ascii=False, indent=0) + "\n", encoding="utf-8")
print(len(tables["en"]), "texts in", len(langs), "languages")
