#!/usr/bin/env python3
"""Builds the web part of the preview into dist/web: python3 build.py  (after assets.py; needs dotnet 8 and node)"""

import re
import shutil
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent
sys.path.insert(0, str(ROOT.parent / "ui-tests"))
import preview  # noqa: E402  the same translation of the game's stylesheet as in the interface tests

OUT = ROOT / "dist/web"
CSS = """
html{padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left);box-sizing:border-box;touch-action:none;user-select:none;-webkit-user-select:none;-webkit-tap-highlight-color:transparent}
html,body{background:#0f1d19;overscroll-behavior:none}
body{position:fixed;inset:0}
#view{position:fixed;inset:0;width:100%;height:100%;display:block}
#panel{position:fixed;left:0;top:0;transform-origin:0 0;overflow:hidden}
#panel>.root{height:100%}
.pass{pointer-events:none}.pick{pointer-events:auto}
.ve-scroll{overflow-y:auto;overflow-x:hidden;touch-action:pan-y;scrollbar-width:none}
.ve-scroll::-webkit-scrollbar{display:none}
.icon,.unknown{background-color:var(--tint);-webkit-mask:var(--img) center/contain no-repeat;mask:var(--img) center/contain no-repeat}
input.ve{outline:none;font:inherit;user-select:text;-webkit-user-select:text}
#loading{position:fixed;inset:0;background:#0f1d19;color:#f6ecd9;display:flex;flex-direction:column;align-items:center;justify-content:center;font-family:InterDisplay-ExtraBold,sans-serif;transition:opacity .5s}
#loading.gone{opacity:0;pointer-events:none}
#loading b{font-size:34px;letter-spacing:2px}#loading i{font-style:normal;font-size:18px;letter-spacing:9px;color:#e3ad4c;margin:4px 0 26px 9px}
#loading div{width:190px;height:5px;border-radius:3px;background:#1f3f37;overflow:hidden}#loading span{display:block;height:100%;width:0;background:#e3ad4c;transition:width .2s}
#trouble{position:fixed;left:16px;right:16px;bottom:16px;max-width:520px;margin:auto;background:#3a1d1d;color:#f6ecd9;border-radius:14px;padding:14px 16px;font:14px/1.4 Inter-Medium,sans-serif;z-index:9}
#trouble p{margin:0 0 8px}#trouble small{display:block;opacity:.75;font-size:11px;word-break:break-word;max-height:90px;overflow:hidden}#trouble button{margin-top:10px;width:100%;min-height:44px;border:0;border-radius:11px;background:#e3ad4c;color:#2b1c04;font:inherit}
#loading p{font:14px/1.4 Inter-Medium,sans-serif;max-width:300px;text-align:center;min-height:60px}
"""


def main():
    css = preview.convert((preview.GAME / "UI/Game.uss").read_text())
    css = re.sub(r'url\("file://[^"]*/Fonts/([^"]+)"\)', r'url("assets/fonts/\1")', css)
    (ROOT / "dist").mkdir(exist_ok=True)
    pub = ROOT / "dist/dotnet"
    shutil.rmtree(pub, ignore_errors=True)
    shutil.rmtree(OUT, ignore_errors=True)
    if not (ROOT / "node_modules/three").exists():
        subprocess.run(["npm", "ci", "--no-audit", "--no-fund"], cwd=ROOT, check=True)
    jobs = [subprocess.Popen(["dotnet", "publish", "Game", "-c", "Release", "-o", str(pub), "-nologo", "-v", "q"], cwd=ROOT),
            subprocess.Popen(["npx", "esbuild", "www/src/app.js", "--bundle", "--minify", "--format=esm", "--target=chrome104", "--external:./_framework/*", f"--outfile={OUT}/app.js"], cwd=ROOT)]
    if any([j.wait() for j in jobs]):
        sys.exit("build failed")
    (OUT / "game.css").write_text(preview.BASE + css + CSS)
    shutil.copy(ROOT / "www/index.html", OUT)
    shutil.copytree(ROOT / "www/assets", OUT / "assets")
    # Texts change more often than models, so they are always taken fresh.
    for f in (preview.GAME / "Resources/Localization").glob("*.json"):
        shutil.copy(f, OUT / "assets/text")
    shutil.copytree(pub / "wwwroot/_framework", OUT / "_framework", ignore=shutil.ignore_patterns("*.gz", "*.br", "*.map", "*.pdb"))
    print(sum(f.stat().st_size for f in OUT.rglob("*") if f.is_file()) // 2**20, "MB in", OUT)


if __name__ == "__main__":
    main()
