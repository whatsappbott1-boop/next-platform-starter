#!/usr/bin/env python3
"""Draft store screens: the real interface pages over Blender pictures of the same shop. They show the plan for text and order.
They are not taken from the app, carry a "draft" mark, and must be replaced before the release.

    cd ui-tests/Tests && dotnet test && cd ../.. && python3 ui-tests/preview.py      # writes the pages
    python asset-pipeline/renders.py backdrop negotiation|counter|street             # writes the backgrounds
    python3 store/drafts.py"""

import html
import json
import re
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parent
PAGES = ROOT.parent / "ui-tests/out"
BACK = ROOT.parent / "asset-pipeline/build/drafts"
OUT = ROOT / "drafts"
SCREENS = [("deal", "negotiation"), ("inspect", None), ("hud", "counter"), ("upgrades", "counter"), ("menu", "street")]
MARK = {"en": "Draft, not taken from the app", "de": "Entwurf, nicht aus der App aufgenommen", "tr": "Taslak, uygulamadan alınmadı"}
SHOTS = """const {chromium}=require('playwright');const jobs=JSON.parse(require('fs').readFileSync(process.argv[2]));(async()=>{const b=await chromium.launch();
await Promise.all([0,1,2].map(async k=>{const p=await b.newPage({viewport:{width:540,height:960},deviceScaleFactor:2});for(let i=k;i<jobs.length;i+=3){
await p.goto('file://'+jobs[i][0]);await p.evaluate(()=>document.fonts.ready);await p.waitForTimeout(200);await p.screenshot({path:jobs[i][1],type:'jpeg',quality:88})}}));await b.close()})()"""

OUT.mkdir(exist_ok=True)
tmp = PAGES / "drafts"
tmp.mkdir(exist_ok=True)
jobs = []
for lang in ("en", "de", "tr"):
    heads = re.findall(r"^\d\. (.+)$", (ROOT / "listing" / f"{lang}.md").read_text(encoding="utf-8"), re.M)
    for i, ((page, back), head) in enumerate(zip(SCREENS, heads, strict=True), 1):
        inner = (PAGES / f"_{lang}_p_{page}.html").read_text()
        if back:
            inner = re.sub(r"background-image:url\('file://[^']*/build/shop/[^']*'\)", f"background-image:url('file://{BACK / back}.png')", inner)
        phone = tmp / f"_{lang}_{page}_phone.html"
        phone.write_text(inner)
        outer = tmp / f"_{lang}_{page}.html"
        outer.write_text(f"""<!DOCTYPE html><meta charset=utf-8><style>
@font-face{{font-family:Inter;src:url('file://{next((ROOT.parent / 'unity/Assets/PawnShopEmpire/UI/Fonts').glob('InterDisplay-ExtraBold.otf'))}')}}
body{{margin:0;width:540px;height:960px;overflow:hidden;background:linear-gradient(#17352c,#0e211c);font-family:Inter;color:#f7ecd6;text-align:center}}
h1{{font-size:38px;line-height:1.15;margin:0;height:132px;padding:0 40px;display:flex;align-items:center;justify-content:center;text-wrap:balance}}
iframe{{border:0;width:400px;height:867px;transform:scale(.9);transform-origin:top;border-radius:34px;box-shadow:0 0 0 7px #0a1613,0 24px 60px #000a}}
p{{position:absolute;left:0;right:0;bottom:0;margin:0;padding:7px;background:#b3261e;font-size:14px}}</style>
<h1>{html.escape(head)}</h1><iframe src="file://{phone}"></iframe><p>{MARK[lang]}</p>""")
        jobs.append([str(outer), str(OUT / f"{lang}_{i}_{page}.jpg")])
(tmp / "jobs.json").write_text(json.dumps(jobs))
(tmp / "shots.cjs").write_text(SHOTS)
subprocess.run(["node", str(tmp / "shots.cjs"), str(tmp / "jobs.json")], check=True)
print(len(jobs), "drafts")
