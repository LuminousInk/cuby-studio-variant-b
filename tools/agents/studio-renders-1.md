TASK=studio-renders-1. Read tools/agents/COMMON.md first and follow it. TOP PRIORITY: user-reported blocker.

## Context
The user says the hero and gallery images on the Cuby Studio page "look worse than roblox graphics". They are raw real-time
captures (live/public/assets/landing/*.webp, assets/presentation/*, thumbs). The quality bar is the OTHER Claude's Variant A,
whose stills are Cycles path-traced renders of its scene: look at /tmp/cuby-shots/ref-varA/*.webp (10 stills) and the landing
captures varA-landing-top.png / varA-part2.png / varA-part3.png in the same folder. The user owns that code: the repo is checked
out READ-ONLY at /home/user/luminousink/5686g (branch cuby-studio-variant-a, folder studio/). NEVER modify that checkout.
Its pipeline: studio/tools/cycles/{render.mjs,render.py,panos.mjs,README.md}, studio/tools/gallery.mjs, studio/tools/bake/bake.py,
studio/src/ui/galleryShots.ts. Reuse and port it to OUR scene (live/src), adapting to our exporter. We already have
tools/render-panoramas.py (bpy Cycles, GLB scene export from tools/render-presentation.cjs) and tools/bake-lightmaps.* (bpy +
OIDN); extend those rather than starting over.

Environment: 4 CPU cores, 15 GB RAM, no Blender binary. `bpy` is not installed; `pip install bpy` works (cp313 wheel, ~350 MB,
Blender 5.x) into a venv outside the repo, e.g. /home/user/venvs/render (set CYCLES_PYTHON like Variant A does). Variant A measured
2.5-5 min per still at 12 spp, 1600x900, 4 threads with OIDN. Run renders with `nice -n 10` and at most 3 threads so other
tasks keep working; make every render resumable and idempotent (skip finished outputs).

## Do
1. Port a still-render pipeline: `node tools/stills/render.mjs <home> <shot-id>` (+ `--all`, `--resume`, `--threads`, `--spp`):
   export our scene at a given camera/time/exterior-material/interior-style, render in Cycles with OIDN, tone-map (AgX/Filmic,
   mild bloom, grain, vignette), write 2400x1350 + 1200x675 + 720x405 WebP (q 80/82/84) and a JSON caption entry.
   Quality levers, in order of impact (do all of them):
   a. Camera: eye height 1.2-1.6 m for exteriors, 28-40 mm equivalent, level verticals, composed rule-of-thirds frames from
      flattering angles (front 3/4, garden elevation, terrace, entry), foreground interest (planting) with shallow depth of field.
   b. Light: low golden-hour sun (elevation 8-18 deg) and a soft afternoon, plus a dusk set with interior lights ON; sky from a
      CC0 Poly Haven HDRI (confirm the license on polyhaven.com/license; the repo already ships hdri/day+dusk), sun disk, real
      cast shadows, GI. Interiors: window light + baked-quality bounce (our baked lightmaps are for real-time; here use Cycles).
   c. Atmosphere: aerial haze on the hills (mist/volume or depth-weighted fog), soft sky gradient, no flat green plane: terrain
      with CC0 PBR ground (ambientCG/Poly Haven; the repo ships textures) with displacement, scatter of grass tufts/shrubs and
      trees from the CC0 models we already have (live/public/assets/models/*), at believable density near the camera and
      alpha-card foliage at distance.
   d. Materials: wood grain/siding/stucco/roof metal with correct scale, rough glass with interior depth (rooms visible through
      windows) and a faint interior glow at dusk, no pure-black or milky glass.
   e. Post: gentle tone curve and white balance per time of day; no clipping; crop away any weak corner.
2. Deliver the first batch inside this task (the full set may span several runs): for each of the 5 PUBLIC homes
   (woodland-modern, modern-farmhouse, aspen, desert-694, desert-1118):
   - `hero`  (golden hour exterior, best angle), `day` (afternoon, different angle), `dusk` (lights on),
   - 2 interiors: great room and primary suite or kitchen, golden-hour or day,
   - 1 before/after PAIR for the comparison sliders: same camera, (a) exterior material swap that the app really offers
     (e.g. natural cedar vs charcoal, white board vs sage) and (b) time-of-day pair (golden vs dusk).
   Order the work so the 5 heroes + 5 pairs finish first (commit them as soon as they exist), then the rest. Never let one slow
   frame block the others: render `--spp` low first (8-12) with OIDN, then optionally refine hero shots to 32-64 spp.
   DO NOT render LA Rebuild (private client home) in this task.
3. Output + wiring: write stills to site/demo/public/studio/img/<home>/<shot>-{720,1200,2400}.webp and a manifest
   site/demo/public/studio/img/manifest.json: {homes:[{id,name,shots:[{id,kind:'exterior'|'interior',space,light,style,alt,
   files:{720,1200,2400}}]}],pairs:[{home,before,after,beforeLabel,afterLabel}]}. Keep each 2400 file <= 380 KB (tune quality/size),
   total <= 22 MB. Also derive the in-app landing frames: replace live/public/assets/landing/<home>.webp for the 5 public homes with
   the same 2-frame stacked layout (two 1440x810 frames: hero + alt) from the new stills, so the app's own landing improves too
   (live/src/ui/landing.css crops the two stacked frames; keep the format). Keep LA's landing image untouched.
4. Document the pipeline in tools/stills/README.md (setup, commands, timings, how to add a shot) and add the shot list as
   data (tools/stills/shots.json) so more shots can be rendered later without code changes.

## Acceptance
- A contact sheet of every delivered still next to the Variant A reference (/tmp/cuby-shots/studio-renders-1/*.jpg). Look at every
  image yourself. The bar: nothing that reads as a game screenshot; no flat green plane, no visible tiling, no hard-edged
  low-poly trees against the sky, no clipped whites, correct perspective.
- Blind Gemini check with tools/gemini-qa.mjs / gemini-ab.mjs (quota is limited; report what you got): old landing/presentation
  stills vs new stills, "which looks like a photograph of a real house?". Report counts honestly.
- Pipeline resumable; timings per still reported; CPU use bounded (nice, <=3 threads); the repo gains only the final webp +
  manifest + tools, not raw renders or the venv (.gitignore them).
- Artifact < 300 files unchanged (stills ship with the website, not the artifact, except the replaced landing webp).
- tsc, vitest, build green.
