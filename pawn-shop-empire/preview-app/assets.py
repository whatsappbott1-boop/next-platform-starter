"""Turns the game's own assets into files a WebView can read: python assets.py  (same Python as asset-pipeline/, see its requirements.txt)

Models become .glb without materials (world.js builds those from materials.json, as MaterialBuilder.cs does in Unity), textures get smaller,
the light maps become RGB9E5. Nothing is modelled or painted here."""

import json
import shutil
import sys
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import bpy  # must come first
import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parent
GAME = ROOT.parent / "unity/Assets/PawnShopEmpire"
ART = GAME / "Art"
OUT = ROOT / "www/assets"


def model(job):
    src, dst, person = job
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.fbx(filepath=str(src), use_anim=person)
    for m in bpy.data.materials:
        m.node_tree.nodes.clear()
    for a in list(bpy.data.actions):  # the importer splits every take into body and face; the game moves the face itself
        if a.slots[0].target_id_type == "KEY":
            bpy.data.actions.remove(a)
    for a in bpy.data.actions:
        a.name = a.name.split("|")[-1]
    if not person:
        bpy.ops.object.select_all(action="SELECT")
        bpy.context.view_layer.objects.active = bpy.context.selected_objects[0]
        bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    dst.parent.mkdir(parents=True, exist_ok=True)
    more = dict(export_animations=True, export_animation_mode="ACTIONS", export_morph=True, export_morph_normal=False, export_try_sparse_sk=True, export_skins=True, export_influence_nb=4,
                export_optimize_animation_size=True) if person else dict(export_animations=False, export_morph=False)
    bpy.ops.export_scene.gltf(filepath=str(dst), export_format="GLB", export_yup=True, export_tangents=False, export_image_format="NONE", export_extras=False, export_cameras=False, export_lights=False, **more)
    return f"{dst.name} {dst.stat().st_size // 1024} KB"


def picture(job):
    src, dst, size, mode = job
    im = Image.open(src)
    if mode == "mask":  # Unity's metal, occlusion, -, gloss become occlusion, roughness, metal
        r, g, _, a = im.convert("RGBA").split()
        im = Image.merge("RGB", (g, a.point(lambda v: 255 - v), r))
    else:
        im = im.convert("RGB")
    if max(im.size) > size:
        im = im.resize((im.width * size // max(im.size), im.height * size // max(im.size)), Image.LANCZOS)
    dst.parent.mkdir(parents=True, exist_ok=True)
    im.save(dst, quality=88 if mode == "colour" else 92, subsampling=0 if mode != "colour" else 2)


def lightmap(name):
    i = bpy.data.images.load(str(ART / f"Lighting/{name}.exr"))
    w, h = i.size
    a = np.empty(w * h * i.channels, np.float32)
    i.pixels.foreach_get(a)
    a = np.clip(a.reshape(h, w, i.channels)[::-1, :, :3], 0, 60000)
    top = np.maximum(a.max(2), 1e-9)
    e = np.maximum(-16, np.floor(np.log2(top))) + 16
    scale = 2.0 ** (e - 24)
    over = np.floor(top / scale + 0.5) == 512
    e, scale = np.where(over, e + 1, e), np.where(over, scale * 2, scale)
    m = np.clip(np.floor(a / scale[..., None] + 0.5), 0, 511).astype(np.uint32)
    (OUT / "light").mkdir(parents=True, exist_ok=True)
    (m[..., 0] | m[..., 1] << 9 | m[..., 2] << 18 | e.astype(np.uint32) << 27).astype("<u4").tofile(OUT / f"light/{name}.rgb9e5")
    return name, w


def main():
    shutil.rmtree(OUT, ignore_errors=True)
    OUT.mkdir(parents=True)
    models = [(f, OUT / "models" / f.parent.name.lower() / (f.stem + ".glb"), f.parent.name == "Characters") for f in sorted((ART / "Models").rglob("*.fbx"))]
    pictures = []
    for f in sorted((ART / "Textures").rglob("*.*")):
        if f.suffix not in (".jpg", ".png"):
            continue
        person, kind = f.parent.name == "Characters", f.stem[-1]
        if f.stem == "sky_A":
            size = 2048
        else:
            size = (512 if kind == "M" else 1024) if person else 1024 if f.stem.startswith("decals") else 512
        pictures.append((f, OUT / "textures" / (f.stem + ".jpg"), size, {"M": "mask", "N": "normal"}.get(kind, "colour")))
    with ProcessPoolExecutor(4) as ex:
        list(ex.map(picture, pictures))
        for line in ex.map(model, models):
            print(line)
    sizes = dict(lightmap(n) for n in ("light_inside", "light_outside"))
    data = json.loads((ART / "Data/light.json").read_text())
    n = data["reflection_size"]
    for room in ("inside", "outside"):
        (OUT / f"light/reflection_{room}.bin").write_bytes((ART / f"Lighting/reflection_{room}.bytes").read_bytes()[: 6 * n * n * 8])
    data["map_sizes"] = sizes
    (OUT / "data").mkdir()
    (OUT / "data/light.json").write_text(json.dumps(data))
    for f in ("shop_layout", "products", "characters", "materials"):
        (OUT / f"data/{f}.json").write_text(json.dumps(json.loads((ART / f"Data/{f}.json").read_text())))
    skip = shutil.ignore_patterns("*.meta")
    shutil.copytree(GAME / "Resources/UI", OUT / "UI", ignore=skip)
    shutil.copytree(GAME / "Audio", OUT / "audio", ignore=skip)
    shutil.copytree(GAME / "UI/Fonts", OUT / "fonts", ignore=skip)
    shutil.copytree(GAME / "Resources/Localization", OUT / "text", ignore=skip)
    shutil.copy(GAME / "Resources/Config/economy.json", OUT / "data/economy.json")
    print(sum(f.stat().st_size for f in OUT.rglob("*") if f.is_file()) // 2**20, "MB")


if __name__ == "__main__":
    sys.exit(main())
