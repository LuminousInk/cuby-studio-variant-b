TASK=bake-quality-all. Read tools/agents/COMMON.md first and follow it.

## Context
la-rebuild-polish-3 (report tools/agents/la-rebuild-polish-3-report.md) fixed blotchy, cloud-like low-frequency patches
on LA Rebuild walls/ceilings by re-baking at production quality: 512-sample cap with adaptive sampling (threshold
0.009), >= 6 diffuse bounces, OIDN with albedo + normal guides, >= ~20 texels/m on walls, 4-texel chart dilation, plus a
chart-local smoothing pass for large plaster planes and a regenerated wall-finish atlas without broad luminance
patterns. The OTHER homes still use the old default bake (tools/bake-lightmaps.py `--samples` default 128/64) and show the
same problem: see /tmp/cuby-shots/interior-camera-all/woodland-modern-desktop-before-after.jpg (dark smudges on the
kitchen and dining walls, After row) and modern-farmhouse-desktop-before-after.jpg (muddy brown, blotchy walls in the
great room, kitchen and dining bay). Homes: woodland-modern, modern-farmhouse, aspen, desert-694, desert-1118
(live/public/assets/lightmaps/<id>/, manifest.json + uv.bin + per-level day/golden WebPs).

## Do
1. Re-bake all five homes (day + golden, every level) with the polish-3 production settings and the same
   denoise/dilation/smoothing steps. Reuse existing file names: +0 files. Size budget: each home's lightmap folder may
   at most double; total growth <= 6 MB. Run homes one after another in the background (resume support exists).
2. Investigate why Modern Farmhouse walls read muddy brown/dark rather than warm white: albedo of its wall finish,
   exposure/EV bias for its rooms, bake energy, white balance. Fix the cause (not by hacking one view).
3. Check 100% crops of previously blotchy walls (Canyon Modern kitchen + dining, Modern Farmhouse great room + kitchen,
   plus one wall per other home): no low-frequency blotches, no seams, contacts preserved.
4. Do NOT touch LA Rebuild's bakes or LA-specific code (another task owns LA).

## Acceptance
- Per home: before/after contact sheet of all authored interior views at desktop high 1600x1000 and phone low 390x664,
  and the 100% wall crops (save under /tmp/cuby-shots/bake-quality-all/). Look at every image yourself.
- Report bake settings, atlas sizes, bytes per home before/after, artifact file count (must stay < 300).
- tsc clean; lightmaps + materials golden suites green (regenerate only intended goldens, list them).
