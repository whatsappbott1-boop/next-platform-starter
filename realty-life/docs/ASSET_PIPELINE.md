# Asset pipeline

Nothing here is built yet, and no assets exist: the client uses engine cubes. This is the specification that the first
imported asset will be held to.

## Flow

```
concept (AI or artist) → model → source/ → validate → client/Content/ → manifest
```

Source files (`.blend`, layered textures, prompts) and processed game assets are stored separately, and both go through Git
LFS. An asset enters `Content/` only through the validator, and a failed check blocks it. Nothing is approved
automatically because it "looks fine".

AI tools are used for concepts and promotional images, and for textures where the licence allows. Generated meshes rarely
have usable topology, UVs or pivots for mobile, so treat them as reference for modelling, not as game assets.

## Acceptance limits

Starting values for mid-range phones, to be corrected by the first device profiling.

| Check         | Limit |
| ------------- | --- |
| Scale         | 1 unit = 1 cm; doors 200 to 210 cm high, seats 42 to 50 cm |
| Pivot         | Bottom centre; doors at the hinge; wall pieces at a bottom corner |
| Triangles     | Small prop 500, furniture 3,000, character 15,000 at LOD0 |
| LODs          | At least 2 above 500 triangles, each at most half of the one before |
| Materials     | 1 per prop, 2 per furniture piece, 3 per character |
| Textures      | Power of two; 1024 at most, 2048 for characters and shared trim sheets |
| UVs           | No overlap in the lightmap channel if baked |
| Collision     | Simple shapes only; none on small props |

## Manifest

One entry per asset: id, source file and hash, processed file and hash, origin (made in-house, bought, generated, with the
tool and its version), licence and proof of purchase, and the measured values for each check above. An asset without a
licence entry does not ship.

## Order of work

1. Validator as a Blender Python script, with deliberately broken files as its tests.
2. Import script for Unreal that reads the manifest.
3. One complete room through the whole pipeline, profiled on a phone, before any bulk production.
