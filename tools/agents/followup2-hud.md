TASK=followup2-hud. Read tools/agents/COMMON.md first and follow it.
Goal: a calm, premium phone HUD. White labels on neutral liquid glass that lets the scene through. Coaching that appears
once, briefly, then clears the image. One location indicator. A bottom stack that shares one set of edges, a dock on
one grid, and clear hierarchy between the mode and the viewpoint. Consistent, current naming. This is the second QA
round: followup-hud-polish and ux-motion (both merged) built today's HUD, and round 1 required neutral glass
(top-to-bottom dE76 <= ~5, panel saturation not above the background's) and labels >= 4.5:1. Keep that look and
motion; fix what is below.

Evidence: second-pass visual-QA captures /tmp/cuby-shots/qa2/<home>-{hero,hero-golden,aerial,interior,night}.png for
woodland-modern, aspen, la-rebuild, desert-694 (model/homes/desertOne.ts) and desert-1118 (desertThree.ts).
iPhone-13 frame, 390x664 CSS px = 780x1328 px, ?q=medium. Coordinates below are 2x pixels unless marked "css px". The
build was main 8c5f8ac (15:24 UTC), BEFORE clouds-marine (it edited App.tsx, parts.tsx, state.ts and styles.css) and
load-time merged. Re-capture on your own build first (recipe at the end) and drop anything that no longer reproduces.
Causes marked "verified" were checked in code on current main; line numbers are approximate.

Parallel work: editor-catalog is running and adds a catalog panel and drag-and-drop (App.tsx, styles.css, src/editor).
Keep your edits local to the selectors and components named below. followup2-interior-photo edits view poses and
furniture in the same spec files, so change only name strings there.

1. (high) The chrome is a flat, nearly opaque charcoal slab, not glass. Measured: in all 25 frames the top bar, hint
   pills, chip row, room label and dock fall in a narrow 38-56 grey band, with a std dev inside each panel of only
   0.1-0.5, so no blurred scene light or structure shows through:
   - la-rebuild dock 42,42,41;
   - aspen-interior chip row 42,41,41 over a ~200 wall;
   - top bar 41-43 in the daytime heroes, ~56 in the white interiors and 38 at night.
   At night the slabs are much lighter than the sky: woodland top bar 38,38,39 against sky 7,19,34. In bright interiors
   the heaviest graphic element is a set of identical dark Material-style cards; at night they become grey slabs pasted
   on the sky. Cause (verified): styles.css ~L53-59 overrides every HUD surface (.top .glass, .card, .views, .dock,
   .plan-level, .room-label, .hint-chip, .timecard, .tools-sheet, .toast) with --glass
   linear-gradient(145deg, rgba(46,46,46,.85), rgba(33,33,33,.87)) over --glass-blur blur(17px) saturate(35%)
   brightness(.6). An 85-87% fill hides the backdrop almost completely. Fix: let the backdrop through but keep it
   colourless. Don't go back to saturate >= 100%; that coloured the glass in round 1.
   - --glass: linear-gradient(145deg, rgba(30,30,30,.58), rgba(20,20,20,.62))
   - --glass-blur: blur(20px) saturate(55%) brightness(.65)
   - --glass-shadow: inset 0 .5px 0 rgba(255,255,255,.28), 0 6px 20px rgba(0,0,0,.16) (a hairline specular rim)
   Rough check: over a ~200 interior wall this gives ~72 grey, about 9:1 for white labels. At night the panel falls to
   ~21-24, close to the sky, so it needs no hour-driven override. Re-measure on aspen-interior, an aerial and a night
   frame: labels >= 4.5:1, top vs bottom dE76 <= ~5, std dev inside panels > ~2. Check the drawers and panels that share
   the tokens (time card, tools sheet, toast, configurator) for contrast too.
2. (medium) Coaching pills never time out. "Drag to orbit" and "Pinch to zoom" appear in all 20 exterior frames,
   including the aerials after a chip tap. "Tap to walk · Drag from lower left" appears in all 5 interiors (y1045-1112),
   over the coffee table (desert-694), the foreground chair (la-rebuild) and the armchair (desert-1118). Cause
   (verified): GestureHints.tsx hides a hint only after that exact gesture fires through nav.onGesture (App.tsx ~L138).
   A visitor who never pinches, or who moves through rooms with the chips instead of tap-to-walk, sees the hint for the
   whole session. Hints, chips and dock together take y1045-1305, about 20% of the screen height. The "drag from lower
   left" copy also points at a floating joystick (Joystick.tsx, left 42% / bottom 40% zone) that has no visible
   affordance at rest. ux-motion, which owned hint behaviour in round 1, has merged, so this is yours. Fix:
   - In useGestureHints, add a session-level "dismissed" flag. Set it ~5 s after hints first show in a mode, and on the
     first input of any kind: chip tap, dock mode change, wheel or canvas pointerdown. Keep the existing per-gesture
     localStorage record.
   - Merge the two orbit hints into one pill: "Drag to orbit · pinch to zoom".
   - While the walk hint is visible, fade in a ghost of the floating stick in its zone (a 1px rgba(255,255,255,.35)
     ring with a dot, pointer-events none), and fade it out with the hint.
3. (medium) The room label repeats the selected chip. In every interior frame the room label at top centre (y133-190)
   duplicates the lit chip. Woodland, LA Rebuild and Palisades 1118 show "Great Room" above a selected "Great Room" chip.
   Where the names come from different fields they almost match: aspen "Great Room + Kitchen" over a "Great Room" chip;
   Palisades 694 "Living · Kitchen · Dining" over a "Living" chip. The label comes from room.name
   (Navigator.updateRoom), the chip from view.name, and Navigator.selectRoomView already lights the matching walk-view
   chip on entering a room that has one. Fix: in App.tsx (~L538) render .room-label only when state.viewId is null, i.e.
   in a room with no authored viewpoint (halls, baths, closets). Optionally shorten the combined room names (aspen.ts
   L287 'Great Room + Kitchen', desertOne.ts ~L263 'Living · Kitchen · Dining') so they read well in the plan labels and
   the brochure too.
4. (medium) The chip row runs to the bezel when it overflows. In the woodland-modern, aspen and la-rebuild interiors the
   .views pill spans x~8-772, with its rounded ends ~1-4 css px from the screen edges, while the top bar and dock are
   inset to x~17-762. The last chip is clipped at the bezel ('Lower Suit' in aspen, 'Be' in woodland). desert-1118
   (x38-742) and desert-694 don't overflow and stay inside. Cause (verified): the phone rule .views { max-width: 100vw }
   (styles.css ~L353), with width: max-content and align-self: center, lets the pill grow 8 css px past .bottom
   (left/right 8px) on each side. App.tsx ~L120 already scrolls the selected chip into view. Fix: in the
   max-width:760px block set .views { width: auto; max-width: 100%; align-self: stretch } so it shares the dock's edges.
   justify-content: safe center keeps short chip sets centred. Overflow then scrolls inside .view-scroll, with its
   existing padding and 28px edge-fade mask.
5. (medium) The Tour cell sits off the dock's grid. The three mode buttons are flex: 1, while Design and Tour are auto
   width (.design-btn padding 0 10px, .dock .tour-launch padding 0 9px), so item centres step x108/283/458/607/713 (gaps
   175/175/150/106) in la-rebuild-hero.png (dock x18-761 y1196-1305). Tour's label sits ~3 px (2x) higher than the
   others (rows y1261-1275 vs y1264-1279), because its icon is a 16px solid filled triangle (IconPlay, icons.tsx ~L20;
   App.tsx ~L532 passes size 16), while the others are 18px outline glyphs. Design and Tour use 10.5px type, the modes
   11px. On phones .dock-sep is display: none, so the three radio modes and the two action buttons run together. Fix, on
   phones:
   - .modes { flex: 3 1 0 }
   - .design-btn and .dock .tour-launch { flex: 1 1 0; height: 44px; gap: 3px; padding: 0 4px; font-size: 11px }
   - render <IconPlay size={18} /> in the dock, and make IconPlay an outline (drop fill="currentColor", keep the 1.6
     stroke with round joins); check the tour player's Play/Pause buttons still read;
   - optionally, a slim .dock-sep (1px x 24px, rgba(255,255,255,.14)) between Plan and Design.
6. (low) Two equal "selected" states sit ~10 px apart. The chip row and the dock use identical glass and an identical
   outlined selected pill, e.g. Exterior + Front in desert-694-hero.png, Exterior + Terrace in woodland. The chip row
   changes width per home (desert-694 x194-586, woodland x116-660, la-rebuild x50-730, against the dock's x18-761), and
   the hint pills are a third width (x135-641), so the bottom is a ragged stack of centred pills. Fix: with 4, the chip
   row always matches the dock's width. In .views .selection use a solid rgba(255,255,255,.9) fill and switch the
   selected chip's text to #111. Keep the dock's outlined selection. The mode is then the primary selected state and the
   viewpoint a clear secondary one.
7. (low) The Design icon reads as a face. IconDesign (icons.tsx ~L13) is a circle with three small dots in an arc and a
   curved stroke at the bottom; at 18px in the dock it reads as eyes and a mouth (la-rebuild-hero.png x574-641
   y1220-1247). Replace it with a glyph that can't be read as a face: three offset material swatches (rounded rects), a
   sliders glyph (three lines with offset knobs), or a palette whose dots cluster upper-left with the thumb notch on the
   right edge. Keep the shared 1.6 stroke with round caps and joins.
8. (low) Mixed and dated naming. The main bedroom is "Master Bedroom" in aspen (room aspen.ts L295, view L638, plus
   "Master Closet" and "Master Bath" at L296-297) and in LA Rebuild (laRebuild.ts L153, L264). It is "Primary Suite" in
   Canyon Modern (woodland.ts L162, L259), and "Primary" as the chip in Palisades 1118 (desertThree.ts L504), whose room
   is "Primary Suite". LA Rebuild's hero chip "Front Right" (laRebuild.ts L258) is a camera direction, not a place. Fix:
   use "Primary Suite", "Primary Bath" and "Primary Closet" in every spec, in room and walk-view names. Rename "Front
   Right" to a place name such as "Street view". Change name strings only, never ids: ids key lightmaps, tours, ?view=
   and saved configurations. Check the plan labels, brochure and test fixtures (src/test/fixtures/laRebuild.ts, the
   brief/lint tests) that reuse these strings, and update expectations where they intentionally change. The LA Rebuild
   product name is the owner's call: leave it and mention it in the report.
9. (low) The time-of-day button shows a sun at night. The button (x605-650 y45-90) shows a sun in all five night frames.
   Cause (verified): App.tsx ~L416 picks the glyph from state.hour, but App never subscribes to engine.events.onHour,
   which Engine.applyHour emits. Every in-app path keeps state.hour in sync (TimeControl, restoreConfiguration, tour
   end), so this shows only when the hour is set on the engine directly, as the capture harness and photo/tour code do
   through window.engine. That still puts a sun over a starry sky in every QA and marketing capture. Fix: next to
   onViewChange (App.tsx ~L140) add engine.events.onHour = (h) => setState((s) => Math.abs(s.hour - h) < 0.01 ? s :
   { ...s, hour: h }), so the engine is the single source for the icon and the TimeControl slider. Make sure this
   doesn't fight the slider while dragging, and doesn't break the clouds-marine sky state.
Out of scope: 3D rendering (followup2-exterior-light, followup2-site-ground, followup2-interior-photo); the editor,
catalog panel and drag-and-drop (editor-catalog, running); the configurator panel contents, the photo panel and the tour
controls beyond the dock's Tour cell. Keep desktop working (check 1280x760) and all panels reachable by keyboard with a
visible focus ring.

Verify. Build, then capture before (an untouched build of main) and after into /tmp/cuby-shots/$TASK/{before,after}/ on
--phone --q low (UI work doesn't need the medium tier; it is faster) for all five homes: the opening view at load and
again 6 s later (hints gone), the hero after tapping the last chip, the aerial, the first walk view, and night at 21:00
set via engine.setHour (the icon must be a moon). Recipe (save as /tmp/cuby-shots/$TASK/acts.py; view.cjs awaits async
evals and supports click/touch/wait/shot actions):
```python
# acts.py <home> <outdir>  ->  --actions JSON for tools/view.cjs
import json, sys
H, O = sys.argv[1], sys.argv[2]
J = lambda q: {'eval': 'engine.nav.jumpTo(engine.spec.views.find(v=>%s)??engine.spec.views[0],{immediate:true}); 1' % q}
A = [{'shot': f'{O}/{H}-hero.png'}, {'wait': 6000}, {'shot': f'{O}/{H}-hero-6s.png'},
     {'click': '.view-scroll .chip:last-of-type'}, {'wait': 7000}, {'shot': f'{O}/{H}-lastchip.png'},
     J('v.id==="aerial"'), {'wait': 7000}, {'shot': f'{O}/{H}-aerial.png'},
     J('v.mode==="walk"'), {'wait': 9000}, {'shot': f'{O}/{H}-interior.png'},
     {'eval': 'engine.setHour(21); 1'}, J('false'), {'wait': 8000}, {'shot': f'{O}/{H}-night.png'}]
print(json.dumps(A))
```
```bash
cd live && npx tsc -b && npx vite build --outDir /tmp/cuby-dist/$TASK --emptyOutDir
O=/tmp/cuby-shots/$TASK/after; mkdir -p $O
for H in woodland-modern aspen la-rebuild desert-694 desert-1118; do
  xvfb-run -a -s "-screen 0 1600x1000x24" node ../tools/view.cjs --dist /tmp/cuby-dist/$TASK --home $H --view hero \
    --phone --q low --settle 8000 --fps 300 --json $O/$H.json --actions "$(python3 /tmp/cuby-shots/$TASK/acts.py $H $O)"
done
```
(Check the chip selector against the DOM first.) Also run a fresh-profile pass: clear localStorage, so the hints show,
then a chip tap, and confirm the hints clear. Add desktop shots (no --phone, 1280x760). Report before/after with python3
+ PIL:
- the glass: label contrast ratios, top vs bottom dE76, std dev inside the panels;
- the bottom stack's left/right edges and the dock item centres;
- hint lifetime;
- the night icon.
Run gemini-qa on the phone shots ("does this UI feel like a calm premium product rather than a game HUD? is anything
clipped, unreadable, duplicated or inconsistent?"). npx tsc -b must be clean. Run npx vitest run src/ui src/test src/nav
and anything else you touch; regenerate only the goldens you intend to change (e.g. ones containing room names) and list
them.
