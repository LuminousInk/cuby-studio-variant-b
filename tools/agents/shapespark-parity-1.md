TASK=shapespark-parity-1. Read tools/agents/COMMON.md and docs/references/shapespark-and-arcware.md first.

## Goal
The owner wants Cuby Studio to do what Shapespark does for a homebuyer or client: explore, click things, switch options and share, with the
same interaction patterns. Capabilities and workflows only: our own code, our own white-on-liquid-glass look, no copied code, assets, wording or
branding. Everything stays inside the artifact (no network at runtime, no WASM, no new server). Credits are tight: keep the change focused,
reuse existing modules, add no heavy dependencies.

## Build (in this order; stop and report if a step needs more than its share)
1. HOTSPOTS. `hotspots[]` in HomeSpec (id, level, position, optional room id, kind info|photo|link|view, title, body, optional image as a path
   in public assets or a data URI, optional camera view). Viewer: camera-facing markers (cheap DOM or sprite overlay, depth-faded, hidden when
   occluded or farther than 25 m, none when the list is empty so frame time is unchanged); tap opens a glass card (text, image, link in a new tab,
   "Go to view"). Editor: an "Add hotspot" tool (tap a surface to place, edit text and image, drag to move, delete, undo/redo), saved in the
   home JSON, `.arch` import/export and the Sweet Home export where it fits. Seed two or three real hotspots on each public home (for example
   "Cedar siding: natural or charcoal stain", "Slider opens to the terrace") using only facts already in the specs.
2. ROOMS AND VIEWS. Clickable room names in plan, orbit and top views (labels with area) that fly the camera to the room with an eased tween;
   a "Views" bar listing the home's named views (reuse the presentation/viewspot data), keys 1-9, previous/next, auto-play guided tour with pause,
   and a Present mode that hides chrome. Respect prefers-reduced-motion.
3. ON-OBJECT MATERIAL PICKER. Tap a wall, floor, cabinet or cladding surface (walk, orbit or top) to open a picker anchored to the tap with
   ball previews (reuse engine/materialBalls.ts and the existing finish library), apply to that surface group only, undoable, with Reset. A
   "Materials" panel with the library grouped by category and drag-and-drop onto a surface on desktop. Keep existing StylePicker behaviour.
4. OPTION SWITCHES. An "Options" panel with named groups per home (siding, roof style, kitchen layout, furniture set, optional wing if the spec
   supports it) as segmented toggles, applied live, with the existing before/after comparison. Use the existing variant data in model/spec.ts.
5. VIEW MODES. Walk, Orbit, Top, Front, Side and Ortho (a true orthographic camera with a correct frustum, cheaper shading, labelled axes). Mode
   switcher in the existing navigation control, keyboard shortcuts, state preserved when switching back.
6. SHARE. A Share panel (existing ExportMenu area): copy link (query params for home, finishes, options, hour, view that the app restores on load;
   note the artifact page itself only allows a plain `#name` hash, so keep the state in the query for the website and in local state for the
   artifact), copy embed snippet (iframe with embed=1, documented messages from embedProtocol.ts), copy hotspot-free "view only" link. No QR, no upload.

## Constraints
- The LA Rebuild home is private: its hotspots, labels and options must not appear in the public build (vite public-build plugin strips it).
- Mobile first: tap targets 44 px, no hover-only interactions, tested at 390x844 and 1440x900.
- Frame time and draw calls unchanged when no hotspot, picker or option is active. Artifact file count may rise to 340 (hard limit 511).
- Do not touch tools/stills, the site folder or desktop-perf-2 files (groundMaterial, post, quality) beyond trivial imports.

## Acceptance
- /tmp/cuby-shots/shapespark-parity-1/: desktop and phone screenshots for hotspots (viewer and editor), room fly-to and views bar, material
  picker, options panel, ortho top/front/side, share panel, for two homes. Look at every image.
- Unit tests for hotspot model/serialisation/visibility culling, view mode camera math, query-state round trip. tsc, vitest, build green;
  tools/qa-journey.cjs and tools/qa/embed-protocol.cjs pass; goldens only rebaselined if intentional and stated.
