#!/usr/bin/env python3
"""Packs dist/web into dist/PawnShopPreview.apk: python3 apk.py  (after build.py; needs a JDK 21 or newer, because the Android 16 classes are made for it)

Uses only the open source parts of the Android tools from Google's and Maven's repositories, no Android SDK. The signing key is made on the first
run and stays in preview.keystore, which is not in the repository. A phone accepts an update only if it is signed with the same key."""

import os
import shutil
import struct
import subprocess
import sys
import urllib.request
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent
DIST = ROOT / "dist"
TOOLS = Path(os.environ.get("PSE_ANDROID_TOOLS", DIST / "tools"))
KEYS = ROOT / "preview.keystore"
GOOGLE, CENTRAL = "https://dl.google.com/dl/android/maven2", "https://repo1.maven.org/maven2"
JARS = {
    "aapt2.jar": f"{GOOGLE}/com/android/tools/build/aapt2/9.5.3-16666295/aapt2-9.5.3-16666295-linux.jar",
    "r8.jar": f"{GOOGLE}/com/android/tools/r8/9.6.3/r8-9.6.3.jar",
    "apksig.jar": f"{GOOGLE}/com/android/tools/build/apksig/9.5.3/apksig-9.5.3.jar",
    "android.jar": f"{CENTRAL}/org/robolectric/android-all/16-robolectric-13921718-2/android-all-16-robolectric-13921718-2.jar",
}
ART = ROOT.parent / "unity/Assets/PawnShopEmpire/Art/AppIcon"
REMINDERS = ROOT.parent / "unity/Assets/PawnShopEmpire/Plugins/Android/Reminders.androidlib/src/main"  # the same file as in the real game
JAVA = Path(shutil.which("javac") or sys.exit("needs a JDK")).resolve().parents[1]  # the Android classes come without java.*
STORED = {".jpg", ".png", ".ogg"}


def run(*a):
    r = subprocess.run([str(x) for x in a], capture_output=True, text=True)
    if r.returncode:
        sys.exit(f"{a[0]} failed:\n{r.stdout[-3000:]}\n{r.stderr[-3000:]}")
    return r.stdout


def fetch():
    TOOLS.mkdir(parents=True, exist_ok=True)
    for name, url in JARS.items():
        if not (TOOLS / name).exists():
            print("fetching", name)
            urllib.request.urlretrieve(url, TOOLS / "part")
            (TOOLS / "part").rename(TOOLS / name)
    if not (TOOLS / "aapt2").exists():
        zipfile.ZipFile(TOOLS / "aapt2.jar").extract("aapt2", TOOLS)
        (TOOLS / "aapt2").chmod(0o755)


def main():
    build = int(sys.argv[1]) if len(sys.argv) > 1 else 1
    fetch()
    work = DIST / "apk"
    shutil.rmtree(work, ignore_errors=True)
    (work / "classes").mkdir(parents=True)
    shutil.copytree(ROOT / "android/res", work / "res")
    (work / "res/drawable-nodpi").mkdir(exist_ok=True)
    for part in ("background", "foreground"):
        shutil.copy(ART / f"adaptive_{part}.png", work / f"res/drawable-nodpi/icon_{part}.png")
    (work / "res/drawable").mkdir(exist_ok=True)
    shutil.copy(REMINDERS / "res/drawable/pse_bell.xml", work / "res/drawable/pse_bell.xml")
    android = TOOLS / "android.jar"
    run(TOOLS / "aapt2", "compile", "--dir", work / "res", "-o", work / "res.zip")
    run(TOOLS / "aapt2", "link", "-I", android, "--manifest", ROOT / "android/AndroidManifest.xml", "--version-code", build, "--version-name", "1.0.0-preview", "-o", work / "base.apk", work / "res.zip")
    run("javac", "-nowarn", "--release", "8", "-cp", android, "-d", work / "classes", ROOT / "android/MainActivity.java", *REMINDERS.rglob("*.java"))
    run("java", "-cp", TOOLS / "r8.jar", "com.android.tools.r8.D8", "--release", "--min-api", "26", "--lib", android, "--lib", JAVA, "--output", work, *(work / "classes").rglob("*.class"))
    with zipfile.ZipFile(work / "base.apk", "a", zipfile.ZIP_DEFLATED, compresslevel=9) as z:
        z.write(work / "classes.dex", "classes.dex")
        for f in sorted((DIST / "web").rglob("*")):
            if f.is_file():
                z.write(f, "assets/web/" + f.relative_to(DIST / "web").as_posix(), zipfile.ZIP_STORED if f.suffix in STORED else None)
    if not KEYS.exists():
        run("keytool", "-genkeypair", "-keystore", KEYS, "-storetype", "PKCS12", "-storepass", "preview", "-alias", "preview", "-keyalg", "RSA", "-keysize", "3072", "-validity", "10000", "-dname", "CN=Pawn Shop Empire Preview")
    out = DIST / "PawnShopPreview.apk"
    print(run("java", "-cp", TOOLS / "apksig.jar", ROOT / "android/Sign.java", work / "base.apk", out, KEYS, "preview", "preview").strip())
    # Android 11 and later refuse an app whose resource table is compressed or not on a 4-byte boundary.
    with zipfile.ZipFile(out) as z, out.open("rb") as raw:
        i = z.getinfo("resources.arsc")
        raw.seek(i.header_offset + 26)
        name, extra = struct.unpack("<HH", raw.read(4))
        assert i.compress_type == zipfile.ZIP_STORED and (i.header_offset + 30 + name + extra) % 4 == 0, "resources.arsc is packed wrongly"
        assert z.testzip() is None
    print(run(TOOLS / "aapt2", "dump", "badging", out).split("\nuses-permission")[0])
    print(out, out.stat().st_size // 2**20, "MB")


if __name__ == "__main__":
    main()
