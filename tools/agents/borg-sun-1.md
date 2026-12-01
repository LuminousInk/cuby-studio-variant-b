TASK=borg-sun-1. Read tools/agents/COMMON.md, tools/agents/borg-rules.md and docs/borg/TRIAGE.md first and follow them.

## Goal
A real "Sun study" for every home, the thing architects and clients ask for: sun path, how many hours of direct sun each room and
window gets on any date, and winter-vs-summer comparison, with the result shown in the 3D view and on the plan, and exported in the
brochure. Clean-room: ladybug (17-ladybug, AGPL-3.0) is an IDEAS-ONLY reference (what a sun-path diagram, sun-hours and EPW-based
climate summary contain). Do NOT copy its code or tables. Implement from the public NOAA solar-position and Meeus formulas.

## Do
1. `live/src/sun/solar.ts`: solar position (azimuth, elevation, declination, equation of time, sunrise/sunset, solar noon) for
   lat/lon/date/time-zone including DST for America/Los_Angeles, in our own words, with unit tests against NOAA calculator reference
   values for Pacific Palisades (34.045 N, 118.527 W) at both solstices and both equinoxes (<= 0.1 deg). Document sources in the file
   header. Compare with the sun direction the engine already uses for time-of-day (sky.ts, takram atmosphere): report any difference
   and keep the engine's visual behaviour unchanged unless it is wrong by more than 1 degree (if so, fix and note it).
2. `live/src/sun/sunHours.ts`: direct-sun analysis. For a date (or a set of dates) and a grid of floor points per room (0.25-0.5 m cells,
   0.9 m above floor) plus per-window sample points, cast rays toward the sun every 10 minutes through the scene using
   three-mesh-bvh (already a dependency; reuse the engine's collision/BVH geometry, roofs/eaves/trees/neighbour mass included,
   transparent glass counts as open). Run in chunks on idle or in a worker; never block a frame; cancelable; works on phone.
   Output: hours of direct sun per cell and per room (mean, max, hours at >= 1 m depth), per window (hours of direct sun),
   and the first/last sun time on the floor.
3. UI (white-on-liquid-glass, existing style): a "Sun" panel from the toolbar sun/time-of-day control (find it in
   live/src/ui/App.tsx and DesignDrawer.tsx): date slider (month/day with solstice/equinox shortcuts), latitude/longitude fields
   (default Pacific Palisades; no geolocation API), a 3D sun-path overlay (analemma arc, hour lines, solstice/equinox arcs and the
   current sun marker, drawn cheaply with line segments, only while the panel is open), a plan-view heat map of direct-sun hours
   per room (cool to warm legend, tap a room for hours on Dec 21 / Mar 20 / Jun 21), and a summary table with the three dates.
   Closing the panel removes every overlay and costs nothing per frame.
4. Export: add a "Sunlight study" page to the brochure PDF (live/src/ui/brochure.ts) with the sun-path diagram (stereographic),
   per-room hours for the three dates, and a one-paragraph plain-language reading ("Great room: 5.2 h of direct sun on Dec 21, 2.1 h on
   Jun 21; the roof overhang shades the south glass in summer"). Generate the text from the numbers, no LLM.
5. Optional EPW-style climate summary (monthly mean temperature, sunshine fraction) ONLY if you can embed a small public dataset for
   Los Angeles with a clear license (e.g. NOAA climate normals, public domain) in under 5 KB. If not, skip and say so.

## Acceptance
- Unit tests for solar.ts (NOAA reference values) and for sunHours (a toy room with a known window and overhang gives the expected hours).
- Screenshots (/tmp/cuby-shots/borg-sun-1/): sun panel desktop and phone for two homes, sun-path overlay in 3D, plan heat map, brochure
  page. Look at every image; numbers sane (winter hours < summer hours for north-facing glass, etc.).
- Frame time with the panel closed unchanged; phone draw calls unchanged; analysis time per home reported (target < 5 s desktop,
  < 15 s phone) and shown as progress.
- THIRD_PARTY_NOTICES.md lists ladybug as "idea only" and NOAA as the formula source. tsc, vitest, build green; artifact < 300 files;
  public build still excludes LA data (the LA home gets the study only in the private build).
