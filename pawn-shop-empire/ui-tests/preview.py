"""Renders the pages written by the UI tests with a browser: python3 ui-tests/preview.py [filter]

USS is close to CSS, so the game's stylesheet is translated and laid out by Chromium. That checks structure, wrapping and overflow in
both orientations. It is a preview, not a Unity screenshot. The same pass rejects properties that UI Toolkit does not know.
"""

import base64
import json
import re
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent
GAME = ROOT.parent / "unity/Assets/PawnShopEmpire"
OUT = ROOT / "out"
SHOP = ROOT.parent / "asset-pipeline/build/shop"

KNOWN = set("""align-content align-items align-self background-color background-image background-position background-repeat background-size
border-color border-width border-radius border-bottom-color border-bottom-left-radius border-bottom-right-radius border-bottom-width border-left-color
border-left-width border-right-color border-right-width border-top-color border-top-left-radius border-top-right-radius border-top-width bottom color
cursor display flex flex-basis flex-direction flex-grow flex-shrink flex-wrap font-size height justify-content left letter-spacing margin margin-bottom
margin-left margin-right margin-top max-height max-width min-height min-width opacity overflow padding padding-bottom padding-left padding-right
padding-top position right rotate scale text-overflow text-shadow top transform-origin transition transition-delay transition-duration
transition-property transition-timing-function translate visibility white-space width word-spacing -unity-background-image-tint-color -unity-font
-unity-font-definition -unity-font-style -unity-paragraph-spacing -unity-text-align -unity-text-outline-color -unity-text-outline-width""".split())


def convert(uss: str) -> str:
    uss = re.sub(r"/\*.*?\*/", "", uss, flags=re.S)
    problems = []
    for block in re.findall(r"\{([^}]*)\}", uss):
        for d in filter(None, (x.strip() for x in block.split(";"))):
            prop = d.split(":")[0].strip()
            if not prop.startswith("--") and prop not in KNOWN:
                problems.append(prop)
            if "calc(" in d or re.search(r"\d(rem|em|vh|vw)\b", d):
                problems.append(d)
    for sel in re.findall(r"([^{}]+)\{", uss):
        if re.search(r":(not|first-child|last-child|nth|before|after)|\+|~", sel):
            problems.append(sel.strip())
    if problems:
        sys.exit("not supported by UI Toolkit: " + ", ".join(sorted(set(problems))))
    fonts = ""
    for f in sorted(set(re.findall(r'url\("(Fonts/[^"]+)"\)', uss))):
        assert (GAME / "UI" / f).exists(), f
        fonts += f'@font-face{{font-family:"{Path(f).stem}";src:url("file://{GAME / "UI" / f}")}}\n'
    uss = re.sub(r'-unity-font-definition:\s*url\("Fonts/([^"]+)\.otf"\)', r'font-family:"\1"', uss)
    uss = re.sub(r"-unity-background-image-tint-color:\s*([^;]+)", r"--tint:\1", uss)
    align = {"left": "left", "center": "center", "right": "right"}
    uss = re.sub(r"-unity-text-align:\s*\w+-(\w+)", lambda m: "text-align:" + align[m[1]], uss)
    return fonts + uss


BASE = """@property --tint{syntax:'<color>';inherits:false;initial-value:transparent}
html,body{margin:0;width:100%;height:100%;overflow:hidden;background:#24382f center/cover}
.ve{display:flex;flex-direction:column;box-sizing:border-box;position:relative;min-width:0;min-height:0;border:0 solid transparent;flex-shrink:1}
.text{display:block;line-height:1.21}
.ve-scroll{overflow:hidden;display:block}
.ve-scroll>*{flex-shrink:0}
"""

TINT = """for(const e of document.querySelectorAll('.ve')){const s=getComputedStyle(e),t=s.getPropertyValue('--tint'),b=e.style.backgroundImage;
if(b&&t&&t!=='rgba(0, 0, 0, 0)'&&t!=='transparent'){e.style.webkitMask=b+' center/contain no-repeat';e.style.background=t}}
window.measure=()=>{const report=[];const W=innerWidth,H=innerHeight;for(const e of document.querySelectorAll('.text')){if(!e.textContent||e.closest('.ve-scroll')&&0)continue;const r=e.getBoundingClientRect();
if(e.scrollWidth>e.clientWidth+1)report.push('text wider than its box: '+e.textContent);const box=e.closest('.ve-scroll');if(!box&&(r.left<-1||r.right>W+1||r.top<-1||r.bottom>H+1)&&r.width)report.push('off screen: '+e.textContent);
const p=e.parentElement.getBoundingClientRect();if(r.height>p.height+2||r.width>p.width+2)report.push('text larger than its parent: '+e.textContent)}
for(const e of document.querySelectorAll('.tap')){const r=e.getBoundingClientRect();if(r.width&&(r.height<39||r.width<38))report.push('small touch target '+Math.round(r.width)+'x'+Math.round(r.height)+': '+(e.id||e.textContent.trim()))}return report}"""

SHOTS = """const {chromium}=require('playwright');const fs=require('fs');(async()=>{const jobs=JSON.parse(fs.readFileSync(process.argv[2]));const b=await chromium.launch();
const report={};await Promise.all([0,1,2,3].map(async k=>{const p=await b.newPage();for(let i=k;i<jobs.length;i+=4){const j=jobs[i];await p.setViewportSize({width:j.w,height:j.h});await p.goto('file://'+j.page);await p.evaluate(()=>document.fonts.ready);
const r=await p.evaluate(()=>window.measure());if(r.length)report[j.name]=r;await p.screenshot({path:j.png})}}));await b.close();console.log(JSON.stringify(report))})()"""

def data_uri(path: str) -> str:
    """Browsers refuse local files as masks, and the icons are tinted through a mask."""
    return "data:image/png;base64," + base64.b64encode(Path(path).read_bytes()).decode()


if __name__ == "__main__":
    css = convert((GAME / "UI/Game.uss").read_text())
    pat = sys.argv[1] if len(sys.argv) > 1 else ""
    jobs = []
    for f in sorted(OUT.glob("*.html")):
        if f.name.startswith("_") or not re.search(pat, f.stem):
            continue
        body = f.read_text()
        kind = re.search(r"_([pl])(\d*)_", f.stem)
        portrait, text = kind[1] == "p", int(kind[2] or 100)
        body = re.sub(r"url\('file://([^']+/(?:Icons|Products)/[^']+)'\)", lambda m: "url('" + data_uri(m[1]) + "')", body)
        cam = re.match(r"<!--camera:(\w*)(?: item:(\w+))?-->", body)
        bg = SHOP / f"{'counter' if cam[1] == 'negotiation' and not portrait else cam[1]}_{'portrait' if portrait else 'landscape'}.png"
        if cam[2]:
            bg = GAME / f"Resources/UI/Products/{cam[2]}.png"
        style = f"body{{background-image:url('file://{bg}'){';background-size:' + ('78% auto' if portrait else '36% auto') + ';background-position:' + ('50% 12%' if portrait else '14% 55%') + ';background-repeat:no-repeat' if cam[2] else ''}}}" if bg.exists() else ""
        page = OUT / f"_{f.stem}.html"
        page.write_text(f"<!DOCTYPE html><meta charset=utf-8><style>{BASE}{css}{style}</style><body>{body}<script>document.body.firstElementChild.style.height='100%';{TINT}</script>")
        # as in Ui.ShortSide
        k = max(0 if portrait else 360, 40000 / text) / 400
        w, h = (round(400 * k), round(867 * k)) if portrait else (round(867 * k), round(400 * k))
        jobs.append(dict(name=f.stem, page=str(page), png=str(OUT / f"{f.stem}.png"), w=w, h=h))
    (OUT / "_jobs.json").write_text(json.dumps(jobs))
    (OUT / "_shots.cjs").write_text(SHOTS)
    r = subprocess.run(["node", str(OUT / "_shots.cjs"), str(OUT / "_jobs.json")], capture_output=True, text=True)
    if r.returncode:
        sys.exit(r.stderr[-2000:])
    report = json.loads(r.stdout)
    for k, v in sorted(report.items()):
        print(k, *sorted(set(v)), sep="\n   ")
    print(len(jobs), "pages,", len(report), "with findings")
