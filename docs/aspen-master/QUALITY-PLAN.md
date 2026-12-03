# Aspen master: quality plan (target: professional architectural visualisation)

Status: DRAFT written 2026-12-03. Owner request: "100x the quality ... professionally rendered like UE5 ... terrain, foliage, structures and furniture masterfully arranged and exceptionally detailed."

## 0. Honest constraints
- No Unreal Engine on this PC. `C:\Program Files\Epic Games` holds two game builds only. The UE5 editor needs an Epic Games Launcher sign-in and roughly 100 GB; the owner must do that step. Agents cannot sign in for them.
- Blender is not installed (installed with owner approval, see section 2). Python is not installed (Microsoft Store alias only).
- Hardware: Ryzen 5 3600 (6 cores, CPU path tracing is slow), Intel Arc A750 (Cycles GPU support on Windows is limited; measure before relying on it).
- Path tracing a 780-frame, 1920x1080 sequence at production sample counts is many hours to days on this machine. "Overnight" can finish a test sequence and a draft, not a perfect master.
- "Perfect" cannot be verified by an agent. The QA gates below are concrete and checkable; visual judgement is by the owner.

## 1. What "professional" means here (checkable targets)
1. Lighting: physically based sky/HDRI (CC0), correct sun, soft contact shadows, global illumination, filmic tone mapping (AgX/Filmic), no clipping in highlights on the stucco or sea.
2. Materials: measured or scanned PBR textures (ambientCG, Poly Haven, CC0). No flat colour surfaces for anything the camera sees closely.
3. Foliage: species-mixed, scale-varied, not repeated clones; grasses and shrubs in clumps, no billboard artifacts at 25 ft.
4. Ocean: animated, Fresnel, sky reflection, foam at the shore; never a flat blue plane.
5. Architecture: correct geometry from the spec (see docs/model-home/aspen), real window glass, correct cladding joints.
6. Interior and furniture: real product-like models, placed to a layout (plan 2D), with contact shadows.
7. Camera: exactly the existing cam_path (26 s, 780 frames, 13.846 deg/s); no changes to camera.mjs.
8. Motion: no flicker, no temporal popping, no noise crawl (denoiser temporal stability checked).

## 2. Tools
- Blender (install via winget, `BlenderFoundation.Blender`), Cycles renderer, OpenImageDenoise. Blender's own Python runs the scene.
- Imports: the app's GLBs in `docs/model-home/aspen/export/` (`aspen-house.glb`, `aspen-house-furnished.glb`, `aspen-with-site.glb`), metres, +Y up.
- Assets (CC0, downloaded once, licences recorded in CREDITS.md): Poly Haven HDRI and textures, ambientCG PBR materials.
- Render box: this PC. The Arc A750 is tested in Cycles; CPU is the fallback.

## 3. Phases (each gated; no phase starts until the previous gate passes)
- P0 Plan and tools: this file; Blender installed and launches headless (`blender -b --python-expr`). Gate: version printed.
- P1 Import and fidelity: import `aspen-with-site.glb`, check counts against `EXPORT-REPORT.md`, render one still. Gate: geometry matches the export report counts; still shows the house.
- P2 Lighting: CC0 golden-hour HDRI; sun matched to the existing sun (az -36, el 10 deg, colour #ffd4a3); AgX tone map; OIDN denoise. Gate: exposure check (no clipped stucco/sea above 0.98 in >2% of pixels).
- P3 Materials: map every GLB material to a CC0 PBR set where the camera sees it; ocean shader; terrain textures. Gate: side-by-side review of 3 close-up crops.
- P4 Foliage: replace repeated instances with species mix from CC0 or Blender's particle system; keep the app's placement as the layout. Gate: no visible repetition in 3 crops.
- P5 Camera and draft sequence: 780 frames at 1280x720, 32 spp, to check timing and motion. Gate: frame-diff spike check (3x median) passes; loop closure passes.
- P6 Hero stills: 1920x1080 at production samples, 3 stills (street, deck, ocean). Gate: owner review.
- P7 Full sequence: 780 frames at chosen resolution, detached, resumable. Only after P6 passes.
- P8 Build choreography and flythrough (existing briefs choreo-1 and fly-1): cannot be started until the static master passes P6.

## 4. Overnight plan (realistic)
1. Install Blender; verify. 2. Import GLB; still at 1280x720 with the current golden-hour light (P1). 3. Add the CC0 HDRI and a proper ocean (P2-P3). 4. Measure seconds per frame at 1920x1080 and decide the draft settings. 5. Start the draft sequence detached if timing allows. Report what finished and what did not.

## 5. Not in scope tonight
- Choreography, flythrough, Higgsfield, any deploy.
