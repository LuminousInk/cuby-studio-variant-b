# Aspen GLB export

All three GLBs come from the settled public Aspen scene. Coordinates are in metres in a right-handed system, with +Y up, +X toward the garage and +Z downhill toward the deck. Y = 0 is the first-floor datum.

| File | Contents and scope |
| --- | --- |
| `aspen-house.glb` | Main house, four-car garage, deck and stairs, lower suites and terraces, and turned ADU. Includes built-in elements from the home root. Excludes the furniture, terrain and vegetation roots. |
| `aspen-house-furnished.glb` | House plus the live furniture and decor, including the deck and lower-terrace furniture. Excludes terrain and vegetation. |
| `aspen-with-site.glb` | Furnished house plus the generic site, including terrain, paving, planting, tree branches and leaves, contextual buildings and the offshore surface. |

The exports include the visible default options. Hidden optional geometry, furniture contact shadows, the wall cutaway, app lighting, sky and other rendering effects are outside the export scope. Site previews frame the house and near landscape. The full site bounds include the distant offshore surface and terrain.

## Re-run locally

From the repository root, with existing live app dependencies, a headless Chromium driver and Chromium:

```powershell
node tools/model-home/export-aspen-glb.mjs --list
node tools/model-home/export-aspen-glb.mjs
node tools/model-home/export-aspen-glb.mjs --only site
```

The exporter builds the public app in memory and serves it over loopback. It strips the render-only instance attribute and exports each placement as a regular glTF node with shared geometry. Per-instance tint becomes a material variant. Opaque textures use JPEG with a 672 px long-edge cap. Alpha-bearing base color maps use PNG with a 1024 px cap. The export retains UV transforms and uses normalized 16-bit normals where the source supplies float normals.

## Verification

| GLB | Size (MB) | Live source meshes | Loaded meshes | Triangles | Materials, live / loaded | Textures, live / embedded / loaded references | Max texture edge |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| House | 4.15 | 51 | 51 | 16,279 | 38 / 38 | 43 / 62 / 113 | 672 px |
| Furnished | 39.53 | 250 | 250 | 499,750 | 156 / 156 | 239 / 276 / 387 | 672 px |
| Site | 65.59 | 388 | 1,177 | 932,694 | 197 / 890 | 285 / 332 / 460 | 1024 px |

The separate `--list` run counted 1,177 site placements from 388 source meshes, including 199 furniture meshes and 810 vegetation placements from 121 vegetation source meshes. All visible source meshes, placements and triangle totals matched in `GLTFLoader`. The check also compared effective transforms and sample vertices per placement. Five furniture meshes required baking shear into their vertices to preserve their live placement. All embedded textures decoded.

Site material variants preserve the live batches' individual tints. Live texture counts include the baked-lightmap textures. glTF repacks metallic and roughness channels, and Three.js can create multiple texture objects from one embedded texture for different UV or color-space settings.

| GLB | Bounding box min (X, Y, Z), metres | Bounding box max (X, Y, Z), metres |
| --- | --- | --- |
| House | (-21.630, -3.150, -10.420) | (21.894, 5.271, 17.780) |
| Furnished | (-21.630, -3.150, -10.480) | (22.458, 5.271, 17.780) |
| Site | (-38000.000, -265.544, -3300.000) | (38000.000, 568.111, 38067.000) |

I inspected the nine 1280 x 800 PNGs in [previews/](previews/), rendered from the reloaded GLBs with hemisphere and directional lights. The front-left views show the four garage bays and dark metal alongside cedar-tone cladding. The deck-side views show the raised deck and both walk-out lower suites. The top views show the 20-degree ADU turn from A101. The garage and lower elevations were visually compared with A104 and A102. Full drawing dimensions were outside this export check.

## What is still missing

- Twelve material bindings to the live Cycles lightmap atlases are omitted because glTF has no equivalent baked-lightmap slot. These are the main and lower day bindings for baseboards, ceilings, tile, wood floors and interior walls, plus the main day concrete and stone-floor bindings. The furnished and site exports recover the TV screen's RGBA DataTexture as a roughness map.
- The site uses the live app's static photo material for the ocean and standard glTF materials for terrain and foliage. The live shoreline shader, terrain blending and wind animation are absent.
- Blender import is UNVERIFIED. Blender was unavailable locally. Verification used plain Three.js `GLTFLoader` in Chromium.
