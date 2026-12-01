> NOTE (orchestrator): skill paths use ".../" abbreviations. Locate them with `rg --files /home/user/research/borg/08-blender-skills | rg <name>`. Written by an OpenCode/DeepSeek digest; verify every bpy setting against Blender 5.x (the bpy module in our venv) before relying on it.

# Render recipes: archviz stills + walkthrough video

Reference-derived recipes for Cuby's Cycles stills pipeline (`tools/stills`, bpy 5.3 on 4 CPU cores, OIDN,
1280-2400 px, GLB from the app) and for headless walkthrough video. Everything is tagged with the source file it
came from. References are MIT and read-only; nothing here was copied verbatim into `tools/`.

Baseline in this repo: `tools/stills/render.py` (shot render + compositor haze + WebP derivatives),
`tools/stills/look.py` (HDRI/sun/practicals/material translation), `tools/render-panoramas.py`
(HOSEK_WILKIE sky + equirect panorama), `tools/render-presentation.cjs` (GLB export of views).

---

## A. Architectural visualisation recipes

### A.1 Sky

Three interchangeable worlds. Prefer a real sky shader for stills that show sky; keep the HDRI path for
photo-matched evenings (it already carries cloud structure and a measured sun position).

**Golden hour (sun 5-12 deg).** Nishita/Multiple-Scattering, no disc (the sun lamp casts the shadow), graded
peach-low / lavender-high.
`/home/user/research/borg/01-openhouse-3d/archviz/sky.py` (`setup_world`)

```python
sky = nt.nodes.new("ShaderNodeTexSky")
sky.sky_type = 'MULTIPLE_SCATTERING'
sky.sun_disc = False
sky.sun_elevation = math.radians(8)          # 5-12 for golden hour
sky.sun_rotation = math.atan2(-sun_dir.x, sun_dir.y)
sky.altitude = 60
sky.air_density = 1.15
sky.aerosol_density = 3.6                   # hazy evening air
sky.ozone_density = 2.4
sky.sun_intensity = 1.0
bg.inputs["Strength"].default_value = 0.55
```

```python
# grade by sin(elevation): warm band low, blue above, +35% lift so the sky never reads flat behind the roof
grade = _ramp(nt, up, [(0.0,(1.30,0.92,0.84,1)), (0.10,(1.12,0.96,0.98,1)),
                       (0.35,(0.80,0.86,1.05,1)), (1.0,(0.62,0.72,1.0,1))])
```

Sun lamp: `energy=2.2`, `color=(1.0,0.80,0.62)`, `data.angle = radians(3.5)`.

**Midday.** Clear, cooler, higher sun (`/home/user/research/borg/01-openhouse-3d/archviz/sky.py:setup_day`):

```python
sky.sun_elevation = math.asin(max(0.02, sd.z))
sky.altitude = 250; sky.air_density = 1.0
sky.aerosol_density = 1.2 * haze; sky.ozone_density = 1.0
bg.inputs["Strength"].default_value = 1.0
sun.data.energy = 3.6; sun.data.color = (1.0, 0.95, 0.88); sun.data.angle = radians(1.2)
```

**Dusk / blue hour.** Sun just below the ridge (`sun_elevation=1.2`, `strength=0.55`) with the two cloud layers
re-tinted by the sun-side dot product; interiors then carry the exposure via practicals. In `tools/stills` dusk is
HDRI strength `fill=0.30 / visible=0.38`, `exposure 0.68`, white balance 6800 K
(`tools/stills/look.py:lighting`, `tools/stills/render.py`).

**Deep-blue "UE5-like" sky with sun disk glare.** Two tricks worth stealing:

1. Deepen **camera rays only** so shaded walls don't turn blue (`sky.py:setup_day`, `deepen`/`shade_warm`):

```python
seen = _mix(nt, 1.0, col, grade, 'MULTIPLY')          # grade: horizon pale -> zenith +blue, -red by up
lit  = _mix(nt, 1.0, col, (1.0+0.25*shade_warm, 1.0+0.12*shade_warm, 1.0-0.1*shade_warm, 1), 'MULTIPLY')
col  = _mix(nt, lp.outputs["Is Camera Ray"], lit, seen)   # Light Path
```

2. Sun disk with a soft shoulder that survives AgX (`tools/stills/look.py:lighting`): dot(Generated, sun_dir),
   `MapRange SMOOTHERSTEP` from `cos(0.42 deg)` to `cos(0.23 deg)`, add `(10.0, 6.5, 3.0)` multiplied by
   `Is Camera Ray`. Direct-light angle and world disk are independent, so the glow does not wash the sky.

**HDRI + sun combination** (`tools/stills/look.py:sky_image/lighting`): load the map, normalise by the median of
the upper half, clip hotspots (`rgb /= max(1, rgb.max()/3.5)`), rotate until the measured `sunTheta` faces the
key, then scale the Background by `Is Camera Ray` (`fill` for transport, `visible` for the background):

| preset | fill | visible | sun energy | sun colour | angle |
|---|---|---|---|---|---|
| golden | 0.58 | 0.69 | 2.5 | (1.0,0.77,0.53) | 0.85 deg |
| evening HDRI | 0.54 | 0.71 | 3.3 | (1.0,0.71,0.46) | 1.15 deg |
| day | 0.67 | 0.81 | 3.0 | (1.0,0.93,0.84) | 2.6 deg |
| dusk | 0.30 | 0.38 | - (no sun lamp) | - | - |

Exposure/white balance per shot (current values worth keeping): golden `0.55 / 6250 K`, day `0.23 / 6550 K`,
dusk `0.68 / 6800 K`, interior `2.9 / 6550 K`.

### A.2 Clouds

**Cheap procedural layers (world shader, no volume).** Two horizontally stretched noise sheets, compressed
toward the horizon, masked to a ~3-40 deg elevation band, tinted by how much the direction faces the sun.
`/home/user/research/borg/01-openhouse-3d/archviz/sky.py` (`setup_world`):

```python
def layer(scale_xy, scale_z, loc, lo, hi, detail, distortion):
    v = _mapped(nt, d, scale=(scale_xy, scale_xy, scale_z), loc=loc)
    n = _noise(nt, v, 1.0, detail=detail, rough=0.62, distortion=distortion)
    mr = ShaderNodeMapRange(clamp=True); mr.From=(lo,hi)      # lo/hi -> 0..1 density
    ...
dens1 = layer(2.0, 9.0,  (0.3,0.1,0.0), 0.50, 0.585, 9.0, 0.8)   # broad streaks
dens2 = layer(5.5, 18.0, (1.7,0.4,0.2), 0.52, 0.630, 7.0, 0.4)   # smaller puffs
dens  = clamp(0.85*dens1 + 0.60*dens2)
band  = ramp(up, [(0.00,0.04,0.35,0.75) -> (0,1,1,0)])            # sin(elevation) window
lit   = ramp(toward, [(0.3,mauve),(0.6,pink),(1.0,warm gold)])    # sun-side undersides
```

Cameras see this at no extra bounce cost; cost is one noise evaluation per sky ray (~2-8 ms/frame at 2400 px).
For a **photo-matched** sky, `sky.py:camera_sky` draws `blob` and `streak` features on the direction-only sky
plane (`p = (d.x/d.z, d.y/d.z)`), again camera-rays-only.

**True volumetric cloud slab (`Principled Volume` in a bounded cube)** - use only when a hero shot needs 3-D
cloud edges: box from ~1.5-4 km, `density 0.02-0.06`, `anisotropy 0.3-0.6`, noise texture (`detail 6-8`) driving
density, sun lamp lights it. Cost on 4 CPU cores: ~1.5-2.5x per-sample (many volumetric steps); keep the slab out
of the frustum when it is not the subject. God-ray haze below is the cheaper alternative.

### A.3 Atmosphere

**World volume scatter for haze and god rays.** `/home/user/research/borg/08-blender-skills/.claude/skills/lighting/SKILL.md`
(Volumetrics: density 0.01-0.1, anisotropy 0.3-0.8). Practical values: exterior haze `density 0.004-0.012`,
`anisotropy 0.6-0.8`; interiors with window beams `0.01-0.03 / 0.6`. Use a large bounded volume (not the whole
world) so rays terminate; on 4 cores budget +30-80% on shots that contain the slab.

**Depth fade for layered hills (cheaper and already shipping).** `tools/stills/render.py:atmospheric_perspective`
is a compositor-only aerial perspective built from the Z pass, no volume sampling:

```python
haze = ShaderNodeMapRange(interpolation_type='SMOOTHSTEP')
haze.From = (26, 260); haze.To = (0, 0.33 if dusk else 0.48)
mask = haze(Depth) * (Depth < 12000)
mix(scene_linear_image, air=(0.10,0.13,0.19) if dusk else (0.36,0.46,0.56), weight=mask)
scene.render.compositor_device = 'CPU'
```

Use the **Mist** pass instead of Z when you want height-independent fog on top of it
(`/home/user/research/borg/08-blender-skills/.claude/skills/compositing/SKILL.md`, `references/pass-stack.md`).
Keep the far-hill treeline haze <= 0.2 or it becomes a grey slab at dusk (`01-openhouse-3d/docs/lessons.md`).

### A.4 Lighting (interiors with windows)

**Portals + daylight fill + camera-ray window exposure** (`tools/stills/look.py:lighting/window_exposure`).
Portals make Cycles sample window light from the glazing solid angle; they need the light tree (default on).

```python
portal = light(scene, 'Window portal', 'AREA', opening['position'])
portal.data.cycles.is_portal = True
portal.data.shape = 'RECTANGLE'
portal.data.size, portal.data.size_y = opening['width'], opening['height']
portal.rotation_euler = inward.to_track_quat('-Z', 'Y').to_euler()

fill = light(scene, 'Daylight through glazing', 'AREA', position + inward * 0.16)
fill.data.energy = min(105, opening['width'] * opening['height'] * 15)
fill.data.color  = (1.0, 0.89, 0.74) if golden else (0.89, 0.94, 1.0)
window_exposure(scene, meta['openings'], -1.15)   # camera-ray-only -1.15 stop filter on the pane
```

**Warm key / cool fill.** Warm practicals `WARM=(1.0,0.76,0.52)`, `WARM_SOFT=(1.0,0.82,0.62)`
(`01-openhouse-3d/archviz/lights.py`); cool daylight comes from the HDRI/sky fill (7500-9000 K equivalent).
Dusk practicals: `energy * 5` (evening) or `* 15` (dusk), `shadow_soft_size 0.085` spot / `0.18` point,
`spot_size = angle*2`, `spot_blend 0.75`.

**Light-tree / sampling hygiene.** `scene.cycles.use_light_tree = True` (default) pays off once you have
10+ emissives; keep fill lights out of camera/glossy/transmission with the *Object* flags
(`visible_camera`, `visible_glossy`, `visible_transmission`) or they show as glowing spheres in glass
(`01-openhouse-3d/docs/lessons.md`). `room_light` fill <= 30% of the fixtures; big emissive panels flood.

### A.5 Camera

`tools/stills/render.py:configure_camera` is the pattern: 36 mm sensor, level verticals by aiming with a
**horizontal-only** vector, then `shift_y` to compose.

```python
delta = xyz(pose['target']) - obj.location
horizontal = delta.copy(); horizontal.z = 0
obj.rotation_euler = horizontal.to_track_quat('-Z', 'Y').to_euler()   # horizon stays level
lens.sensor_width = 36
lens.lens = pose['lens']            # 24-36 used by our catalog
lens.shift_y = pose.get('shift', 0) # +0.018..0.044 exterior, -0.03 interior
lens.dof.use_dof = True
lens.dof.focus_distance = pose.get('focus', delta.length)
lens.dof.aperture_fstop = pose.get('fStop', 5.6)
lens.dof.aperture_blades = 9
```

Lenses actually in `tools/stills/shots.json`: 24-25 mm interiors, 28-36 mm exteriors; f/4 golden/dusk, f/5.6 day.
Eye height 1.5 m stills, 1.62 m tour (`live/src/nav/tourPath.ts:EYE`).
Source: `/home/user/research/borg/08-blender-skills/.claude/skills/archviz/references/archviz-camera.md`,
`.../camera-cinematography/SKILL.md`, `.../camera-cinematography/references/dof-guide.md`.

### A.6 Look (grade)

```python
scene.view_settings.view_transform = 'AgX'
scene.view_settings.look = 'AgX - Medium Low Contrast'
scene.view_settings.exposure = ...
```

Order: exposure first, then creative grade
(`.../compositing/references/grade-presets.md`). Compositor bloom in `01-openhouse-3d/archviz/polish.py:setup_compositor`:

```python
glare = CompositorNodeGlare()
glare.Type='Bloom'; glare.Threshold=1.2; glare.Strength=0.12; glare.Size=6; glare.Saturation=0.85
```

Post-finish in `tools/stills/render.py:finish_image` (numpy/Pillow, after AgX): highlight-only bloom
(`glow = blur(pixels * clip((peak-226)/29))`, `pixels*0.984 + 0.024*glow`), vignette
`1 - 0.105*corner**2`, grain `N(0, 0.54)`. Blender 5.x note: the compositing tree is a node group whose
`NodeGroupOutput` is the result (`01-openhouse-3d/docs/lessons.md`).

### A.7 Performance on 4 CPU cores

Baseline from `tools/render-panoramas.py:load_cycles` (portable CPU profile):

```python
cycles.device='CPU'; cycles.adaptive_min_samples=4; cycles.adaptive_threshold=0.08
cycles.use_denoising=True; cycles.denoiser='OPENIMAGEDENOISE'
cycles.denoising_use_gpu=False; cycles.denoising_input_passes='RGB_ALBEDO_NORMAL'
cycles.max_bounces=5; diffuse=3; glossy=2; transmission=4; transparent_max=8
cycles.caustics_reflective=False; cycles.caustics_refractive=False
cycles.sample_clamp_indirect=5
scene.render.use_persistent_data=True
scene.render.threads_mode='FIXED'; scene.render.threads=3
```

Per-shot `tools/stills/render.py` raises bounces for interiors (`max 8, diffuse 6, transparent 14`, clamp 8,
`adaptive_threshold 0.12`, min samples 3). On CPU, adaptive min = 3-4 stops the denoiser smoothing flat walls
into banding; threshold 0.08-0.12 keeps 8-10 spp useful.

Budgets/estimates (from `tools/stills/README.md` and `01-openhouse-3d/docs/render-performance.md`): 8 spp at
1280 px = 28-83 s/still, 1600 px = 46-89 s (3 threads, no GPU); 1080p video = 6.9 s/frame at 32 spp CPU OIDN,
2.55 s/frame at 16 spp/thr 0.05 with GPU OIDN. Guides: raise `sample_clamp_indirect` before adding spp; OIDN with
albedo+normal guides is what lets 8 spp pass; never run two full-scene renders at once.

**Resumable batch.** `tools/stills/render.mjs` skips a shot when all three WebP derivatives exist and the 2400 px
one is <= 380 KB (checks the VP8 header, not just file size). For video-scale runs copy the fingerprint idea from
`01-openhouse-3d/archviz/production.py`: hash the scene + Blender version + device + filter settings into
`run.json`, refuse resume on a changed hash, verify existing PNG dimensions, chunk 96 frames with a per-chunk
timeout, and never fabricate frames.

### A.8 Vegetation / ground dressing

**Instancing** (`01-openhouse-3d/archviz/scatter.py`): prototypes live in a collection that is *not* linked to the
scene; one point-cloud object instances them so 10k trees cost prototype memory only.

```python
ci  = GeometryNodeCollectionInfo(transform_space='ORIGINAL',
        Separate Children=True, Reset Children=True, Collection=protos)
iop = GeometryNodeInstanceOnPoints(Pick Instance=True)
# named attributes: proto (INT) -> Instance Index, rot (FLOAT_VECTOR) -> EulerToRotation, scale (FLOAT_VECTOR)
```

**Particle grass/leaf cards** (`01-openhouse-3d/archviz/polish.py:add_grass/add_leaf_cards`): hair particles,
`child_type='INTERPOLATED'`, `children=6-12`, `radius_scale 0.0035`, `clump 0.0-0.15`, emit only from
`normal.z > 0.7` (vertex group `top`). Cost: solver runs once; render cost is curve count, so cap children.

**Our foreground `.tools/stills/look.py:scatter_groundcover`**: ray-cast down onto terrain within a forward cone,
reject `normal.z < 0.65`, 320-420 linked tufts, height 0.10-0.42 m; cheaper than a GN scatter for a still.

**Ground displacement from CC0 PBR** (`tools/stills/look.py:ground_material`): triple box-projection scans at
3.4/4.75/6.4 m with independent rotation, macro-noise blend, slope-to-rock mask (`MapRange 0.55..0.88` on N.z),
then `DISPLACE` modifier with a CLOUDS texture (`noise_scale 0.72`, `strength 0.035`, global coords) for
centimetre relief. Keep authored site grades/foundations unmodified (`01-openhouse-3d/docs/realism.md`).

---

## B. OpenHouse 3D walkthrough video pipeline

Reference entry points: `01-openhouse-3d/archviz/film.py` (moves, baking, VSE assembly), `archviz/filmkit.py`
(timing constants, titles, contact sheets), `archviz/production.py` (chunked resumable renders), `run.py` (CLI),
`docs/production.md`.

**Camera path: cardinal Hermite through waypoints, eased at both ends.** `film.py:_hermite(pts, ease=(0.0,0.0))`;
`ease` scales the end tangents (0 = come to rest, 1 = keep velocity through the cut). A shot is
`wp=[(cam, target), ...]` evenly spaced in time; a take is timed keys with `(t, cam, tgt, lens, fstop, exp)`.
Frames are baked 1:1 (`film.py:bake_shot`):

```python
cd.sensor_width = 36; cd.clip_start = 0.05; cd.clip_end = 800
cam.rotation_quaternion = (tgt - loc).to_track_quat('-Z', 'Y')
cd.lens = l0 + (l1 - l0) * smoothstep(s)          # lens drift is eased, position is Hermite
cd.dof.focus_distance = (tgt - loc).length         # focus follows the aim point
```

Path safety: `film.py:clearance` ray-casts 14 directions at 0.6 m plus 0.5 m straight ahead every 2nd frame and
flags `< 0.45 m` tight or a blocked lens. Port that for our `TourPlayer` paths.

**Frame render loop** (`film.py:render_shot`): `fps 24`, 1920x1080, PNG frames into `frames/<shot>/f_####.png`,
existing frames skipped; a separate 1-sample vector pass for temporal filtering
(`01-openhouse-3d/docs/production.md`).

**Assembly** (`film.py:assemble`, Blender VSE, no external ffmpeg): `MPEG4/H264`, `constant_rate_factor='PERC_LOSSLESS'`,
`ffmpeg_preset='GOOD'`, `gopsize=12`, `DISSOLVE=10` frames (0.42 s), fade 30/40, AAC 192 kbps if music.
When encoding outside Blender (`archviz/comparison.py`) the flags are:
`-c:v libx264 -preset slow -crf 12 -pix_fmt yuv420p -threads 8 -color_primaries bt709 -color_trc bt709
-colorspace bt709 -movflags +faststart`. For web looping derive a short `-crf 20 -g 24` H.264 (or VP9/webm) from
the master and take the poster from frame 1.

**Adapt to our tour** (`live/src/nav/tourPath.ts`, `TourPlayer.ts`): a `TourShot` already exposes
`sample(progress, pose)` plus `duration`/`hold`/`cut`; bake one Blender camera per shot by sampling at
`fr = 1..round(duration*24)` and letting `hold` repeat the last frame. Our cross-cut is `DIP=0.23 s` fade rather
than a dissolve - implement it as a short opacity fade or as a 5-frame black dip in the VSE. Aim easing is
`smoothstep(k, 0.18, 0.88)` on `ahead`; keep `EYE=1.62`, `CLEARANCE=0.18` for the clearance test. Keep the
titles/post-processing in `tools/stills/render.py:finish_image` for consistency with stills.

**CLI / resource estimates.** Reference:
`blender -b --python run.py -- --house walsh --film take --film-preview` (Workbench path check, minutes),
then `python -m archviz.production --scene arrive.blend --out runs/arrive --shot arrive --device CPU --chunk 96
--timeout 3600`, then `--film-encode --film-out ...`. On 4 cores at 8 spp / 1280 px (~40 s/frame measured for
stills) budget **~16 min per second of 24 fps video**; at 720 px and 6-8 spp it drops to ~7-8 min/s; a 30 s
tour is therefore 3.5-8 h - preview with Workbench (0.2 s/frame) first and render only the kept shots.

---

## C. Apply to Cuby (prioritised, 10 changes to `tools/stills`)

1. **Sky first: add a Nishita "clear" sky preset** beside the HDRI path in `look.py:lighting`. For day:
   `MULTIPLE_SCATTERING`, `sun_disc=False`, `altitude 250`, `air_density 1.0`, `aerosol 1.2`, `ozone 1.0`,
   strength `1.0`, sun `3.6 / (1.0,0.95,0.88) / 1.2 deg`; camera-only `deepen` so shade stays neutral.
2. **Golden-hour sky preset** for `sky: "evening"` as a fallback when the HDRI fetch fails:
   `sun_elevation radians(8)`, `altitude 60`, `air_density 1.15`, `aerosol 3.6`, `ozone 2.4`, strength `0.55`,
   with the peach/lavender elevation ramp.
3. **Two procedural cloud layers** in the world (no volume): scales `(2.0,2.0,9.0)` and `(5.5,5.5,18.0)`,
   `detail 9/7`, distortion `0.8/0.4`, density ramps `0.50-0.585` / `0.52-0.63`, elevation band
   `0.04..0.35` full, `0.75` off, warm sun-side tint.
4. **Sun-disk glare** on top of the HDRI: dot(Generated, sun_dir) -> `SMOOTHERSTEP cos(0.42)..cos(0.23)` ->
   add `(10, 6.5, 3) * Is Camera Ray` (already in `look.py`; make it default for `golden`/`day`).
5. **Cloud/haze depth fade**: swap the depth-only aerial perspective for `Mist` pass when hills are in shot, or
   keep Z but expose `From (26,260)` / `To (0.33 dusk / 0.48 day)` as shot JSON keys; clamp far-treeline haze
   <= 0.2.
6. **Window portals** (`data.cycles.is_portal = True`) on every `openings[]` in interiors, plus the -1.15 stop
   camera-ray window filter; confirm `cycles.use_light_tree = True` and `visible_camera/glossy/transmission`
   off on the fill lights.
7. **OIDN guides**: keep `denoising_input_passes='RGB_ALBEDO_NORMAL'`, `denoising_use_gpu=False`; set
   `adaptive_threshold` 0.10-0.12 and `adaptive_min_samples 3` per shot rather than a global 0.08.
8. **Look**: keep `AgX - Medium Low Contrast`, `exposure` per light preset + `white_balance_temperature`
   (6250/6550/6800 K); replace the vignette/grain constants only after a side-by-side.
9. **Scatter**: keep the ray-cast groundcover, but seed from the shot id (currently `Random(174)`) so
   re-renders are deterministic and `--resume` can skip.
10. **Batch**: add the `run.json` fingerprint + PNG-verify resume from `production.py` to `render.mjs` before the
    first long video/tour batch; chunk with a timeout and never invent frames.

---

## D. Source files drawn from

All references MIT (verified in `docs/borg/TRIAGE.md`); add rows to `THIRD_PARTY_NOTICES.md` (not yet created)
as "reference" entries, not copied code.

| Source path | What we took |
|---|---|
| `/home/user/research/borg/01-openhouse-3d/archviz/sky.py` | Nishita golden-hour/midday/dusk parameters, cloud layers, camera-only sky grade, sun disk |
| `/home/user/research/borg/01-openhouse-3d/archviz/lights.py` | WARM/WARM_SOFT, `add_light`, `area_light`, `room_light` energies |
| `/home/user/research/borg/01-openhouse-3d/archviz/rendering.py` | CPU/GPU device selection pattern, explicit CPU state |
| `/home/user/research/borg/01-openhouse-3d/archviz/polish.py` | Grass/leaf particles, `set_dof`, compositor bloom, holey canopy |
| `/home/user/research/borg/01-openhouse-3d/archviz/scatter.py` | GN Instance-on-Points prototype scattering |
| `/home/user/research/borg/01-openhouse-3d/archviz/film.py` | Hermite camera moves, bake, clearance probes, VSE assembly |
| `/home/user/research/borg/01-openhouse-3d/archviz/filmkit.py` | FPS 24, DISSOLVE/FADE, titles, contact sheets |
| `/home/user/research/borg/01-openhouse-3d/archviz/production.py` | Resumable chunked render + fingerprint |
| `/home/user/research/borg/01-openhouse-3d/archviz/comparison.py` | libx264 flags, bt709 metadata, faststart |
| `/home/user/research/borg/01-openhouse-3d/docs/render-performance.md` | Measured s/frame, adaptive/denoise conclusions |
| `/home/user/research/borg/01-openhouse-3d/docs/lessons.md` | Blender 5 compositor/VSE/light-flag gotchas |
| `/home/user/research/borg/01-openhouse-3d/docs/realism.md` | Detail checklist, scale/vegetation/lighting failures |
| `/home/user/research/borg/08-blender-skills/.claude/skills/archviz/SKILL.md` | Workflow, MUST/MUST-NOT, delivery |
| `.../skills/archviz/references/archviz-camera.md` | Shift for verticals, 24-35 mm interiors, eye height |
| `.../skills/archviz/references/archviz-lighting.md` | HDRI + portals + practicals |
| `.../skills/lighting/SKILL.md` | Light types, Kelvin, HDRI strength, volumetrics density/anisotropy |
| `.../skills/lighting/references/cinematic-light-rigs.md` | Golden-hour rig, AgX/Medium look pairing |
| `.../skills/rendering/SKILL.md` | Cycles samples/bounces table, passes, colour management |
| `.../skills/lookdev/SKILL.md` | One-variable-at-a-time loop, grey pass |
| `.../skills/compositing/SKILL.md` + `references/pass-stack.md`, `references/grade-presets.md` | Beauty stack, mist pass, grade presets |
| `.../skills/camera-cinematography/SKILL.md` + `references/dof-guide.md`, `lens-and-composition.md`, `camera-move-library.md` | Lens/intent, DOF focus, moves, naming |
| `.../skills/realistic-style/SKILL.md` | Real-world scale table, PBR accuracy |
| `.../skills/materials/SKILL.md` | PBR value ranges (glass 1.45 IOR, fabric sheen, concrete roughness) |
| `.../skills/vegetation-artist/SKILL.md` | Cards + atlas + scatter LOD decision |
| `.../skills/geometry-nodes/references/scatter-systems.md` | Grass/rock densities, normal-up cull, instance caps |
| `.../skills/set-dressing/SKILL.md` | Density/cluster rules for interior stills |
| `.../skills/environment-artist/references/composition.md` | Layers, thirds, scale cues, path validation |
