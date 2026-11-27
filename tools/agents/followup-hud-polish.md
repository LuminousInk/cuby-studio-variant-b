TASK=followup-hud-polish. Read tools/agents/COMMON.md first and follow it.
Goal: on a phone the HUD should read as a calm, premium glass product, not a game HUD: neutral glass that doesn't take
on the scene's colour, labels at >= 4.5:1 contrast in every scene, nothing clipped or wrapped, a chip row that always
shows where you are, no permanent joystick, and as much of the render visible as possible.

Evidence: visual-QA captures /tmp/cuby-shots/qa/<home>-{hero-initial,aerial,interior,night}.png (iPhone-13 frame,
390x664 CSS px = 780x1328 px; coordinates below are 2x pixels). IMPORTANT: they were built from main e93a557 (10:17 UTC),
BEFORE ux-motion merged. ux-motion already changed a lot of this (live/src/ui/styles.css + App.tsx): --glass is now a
dark body (linear-gradient(145deg, rgba(41,48,50,.70), rgba(20,26,29,.67))), --glass-blur blur(17px) saturate(125%),
--text-dim .86, body text system-ui (Chakra Petch only on .brand-word), chips/dock/card title/facts in sentence case
with ~.025em tracking, the facts card shows only while Info is open, the chips sit in one glass pill (.views.glass) and
the selected chip/mode is a shared .selection morph. So re-capture on your build first (recipe at the end), re-measure
each finding below, and only fix what still reproduces; keep ux-motion's look and motion, don't revert it. qa-sweep
(running) may land small App.tsx/styles.css fixes (plan labels); configurator (running) owns the design panel and
price sheet, photo-mode owns the photo panel: only move their entry buttons, don't restyle their contents.

Findings, re-measure each:
1. (high, likely fixed by ux-motion) Glass took on and boosted the colour behind it (old --glass was a .18-.06 white
   wash with saturate(185%)): aspen-hero-initial switcher + facts card ~53,89,138 over sky 40,62,92 (HSL sat .39->.45)
   while chips + dock were mustard ~177,158,105 over lawn ~152,141,107 (.16->.32); aspen-aerial switcher peach
   (177,155,139); desert-1118-interior dock rust (109,46,21 to 118,63,43); la-rebuild-interior 4th action button
   (brochure) ~119,109,105 vs ~93,90,99 for the first three, only because of the white wall behind it, reading like a
   stuck selected state. Target: top and bottom chrome within ~5 dE of each other in the same frame and panel
   saturation not above the background's. If it still drifts, drop saturate() to ~100-112% and/or add brightness(.8)
   to --glass-blur (.joystick, .room-label and the drawers use the same tokens).
2. (high) Label contrast. Before ux-motion: inactive chip/dock labels (74% white) measured ~1.9-2.0:1 on the mustard
   glass in aspen-hero-initial, selected labels ~2.3:1; 'ASPEN' in the aspen-aerial switcher ~2.5:1; BED/BATH/SF ~2.8:1;
   the 9.5px '02 / 05' counter ~3:1. Re-measure (python3 + PIL: WCAG contrast of text pixels vs the local glass
   background) on the aspen hero and aerial, desert-1118 interior and a night frame. Every label >= 4.5:1. If something
   still fails, adjust --text-dim / a soft text-shadow (0 0 1px rgba(0,0,0,.4), 0 1px 8px rgba(0,0,0,.25)); add a
   luminance-adaptive scrim only as a last resort, driven by a value the engine already has (exposure / adaptive
   luminance), never by readRenderTargetPixels polling (stalls the GPU on phones).
3. (high) Walk-mode room label wraps with a dangling separator: 'GREAT ROOM + / KITCHEN' (aspen-interior), 'LIVING ·
   KITCHEN · / DINING' (desert-694-interior); pill ~195 pt wide (x195-585), text left-aligned, right ~30% empty.
   Cause (still on main): .room-label { left:50%; transform:translateX(-50%) } has no width, so shrink-to-fit is capped
   at the 195 pt between left:50% and the viewport edge, and uppercase + letter-spacing .3em forces the wrap
   (styles.css ~L106-108, phone ~L309). Fix: left:0; right:0; margin-inline:auto; width:max-content; max-width:calc(100vw
   - 32px); transform:none; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; text-align:center; sentence
   case, letter-spacing ~.03em (match ux-motion's chips). Optionally shorten the combined names in the specs (aspen.ts:277
   'Great Room + Kitchen', desertOne.ts:262 'Living · Kitchen · Dining'); check the plan labels and the brochure, which
   use the same names.
4. (medium) The last visible chip is cut off square ~8 pt inside the right bezel with no fade: 'AER' (woodland, aspen
   heroes), 'COVERED DECI' (la-rebuild hero), 'MASTER BEDI' (aspen, la-rebuild interiors), 'LIVIN' (desert-694 hero),
   'GRE' (desert-1118 hero), house icon + 'F' (desert-694 interior). On phones .bottom is inset left/right 8px and
   .views { overflow-x:auto; max-width:none } clips at that box. Fix: bleed the scroller to the bezel and fade its ends
   (.views { margin-inline:-8px; padding-inline:8px; scroll-padding-inline:8px; scroll-snap-type:x proximity;
   mask-image / -webkit-mask-image: linear-gradient(90deg, transparent 0, #000 10px, #000 calc(100% - 44px),
   transparent 100%) } and .chip { scroll-snap-align:start }); centre the chips with justify-content: safe center when
   they all fit. Adapt to the single glass pill ux-motion introduced (the pill's rounded end must not be chopped).
5. (medium) Navigation doesn't show where you are. state.viewId is set only by goView (chip click), ?view= and the tour
   (App.tsx ~L37, L89, L235, L244); Engine.loadHome silently falls back to spec.views[0] (Engine.ts ~L331) and goMode
   (dock Walk in / Exterior) never updates it. In normal use no chip is lit after load in any home; after the aerial
   jump TERRACE / WALK-OUT / FRONT RIGHT stays lit while AERIAL is unlit or scrolled off; in interiors the 'GREAT ROOM'
   label shows while the Great Room chip is unlit. Fix: add events.onViewChange(id | null) to Engine; emit it from
   Navigator.jumpTo / flyTo (nav/Navigator.ts ~L237-241) and from the loadHome fallback; emit null once an orbit drag
   passes ~8 px; in walk mode map onRoomChange to the matching walk view; in App.tsx set viewId from it and call
   chipRef.scrollIntoView({ inline:'center', block:'nearest', behavior:'smooth' }). Don't fight TourPlayer's own
   onTourChange updates. Make sure the selected state (.selection) is unmistakable on every background (QA: woodland's
   selected TERRACE was just a grey-green pill among olive ones).
6. (medium) Permanent virtual joystick: 120 pt glass thumb-stick (x45-283 y825-1062) in the lower left of every touch
   walk frame even when idle (App.tsx ~L399 renders it whenever mode is walk and isTouch), ~10 px above the chip row,
   tinted by the floor, covering the sofa/armchair (woodland), dining chairs and table legs (desert-1118), bar stools and
   sofa edge (la-rebuild). Make it a floating stick: render nothing at rest; on pointerdown in the lower-left area of the
   canvas mount the base at the touch point and fade it in (0 -> ~.55 over 120 ms), remove it on pointerup /
   pointercancel; style it as a 1 px rgba(255,255,255,.6) ring with a 28 px dot, no backdrop-filter, no fill. Drive the
   base position from state in Joystick.tsx instead of the fixed .joystick { left:22px; bottom:... } CSS. Tap-to-walk
   stays the main input; update the walk hint copy (GestureHints.tsx, e.g. 'Stick to move') to match, copy only.
7. (medium) Chrome height. Before ux-motion the chrome took ~45% of the phone height (switcher y20-115, action row
   y127-200, facts card y225-362 at the top; chips + dock y~1070-1305) and the home name appeared twice. The card is now
   only shown with Info open; re-measure the at-rest stack and aim for <= ~30%. If the house still sits under the
   chrome, shift the image into the free band with camera.setViewOffset(w, h, 0, (bottomInset - topInset) / 2, w, h)
   (note: a positive y offset moves the image UP) applied only when the engine is not capturing; clearViewOffset() for
   photo, path-trace, brochure and thumbnail captures (engine.capturing paths; don't edit photo.ts).
8. (low) Second toolbar of six unlabelled equal-weight icon buttons (info, time, photo, edit, brochure, share) on its
   own right-aligned row on phones (--mobile-action-row: 56px), dead space at its left; pencil (edit) and document
   (brochure) glyphs are hard to tell apart; the brand button and the switcher name both open the collection panel. On
   phones keep only time-of-day visible as a compact sun/moon button in the switcher row and fold the rest into one '⋯'
   button that opens a bottom sheet with labelled rows; then drop --mobile-action-row and re-check every offset that
   depends on it (.card, .room-label, .scrim, .toast, .editor). Keep CubyMark (brand call, it echoes the Cuby logo).
9. (low) Cross-mode chips: App.tsx ~L368 appends interiorViews.slice(0, 2) in exterior mode and exteriorViews.slice(0,
   1) in walk mode; always last, they land at the clipped edge as mixed-icon fragments (walker 'LIVIN', 'GRE', house +
   'F'). Drop the .concat(...) (or move cross-links into the dock tabs' behaviour) and make the chips clearly secondary
   to the dock (about 30 px high, lighter or no fill, small active indicator).
10. (low) Facts line: dimensions render "82' ×28'", "111' ×74'8\"", "51'7\" ×30'8\"": gap before the × and none after
   (JSX <b>{width}</b>×<b>{depth}</b> plus .facts b { margin-right:3px }), with straight ASCII ' and " from the spec
   strings. Format in App or the catalog, e.g. const ft = (s) => s.replace(/'(?=\d)/, '′ ').replace(/'/g,
   '′').replace(/"/g, '″'), render {ft(w)} × {ft(d)} (82′ × 28′, 51′ 7″ × 30′ 8″), drop the margin-right in favour of a
   normal space, add font-variant-numeric: tabular-nums; units lower case separated by ' · '.
11. (medium, mostly done) Typography: residual wide-tracked caps after ux-motion: .room-label .3em uppercase, .sw-count
   .3em / .24em, .card-kicker .22em, phone .sw-title .1em / .08em. Keep uppercase (~.12em) only for the small counter
   and kicker; titles -0.01-0em. Swapping the brand face (Chakra Petch on the wordmark) is an owner decision: don't.
12. (low, likely fixed) Chip drop shadows were cropped to the scroller box, leaving a straight shadow line under the
   pills (aspen-hero-initial x16-764 y1068-1148 with a contrast stretch). Verify with a contrast stretch that no
   straight-edged shadow remains around the .views pill; if it does, use an inset-only shadow inside the scroller.
Out of scope: transitions, loading screen, gesture-hint behaviour and collection gallery (ux-motion), tour controls
(tour), configurator panel contents (configurator), photo panel (photo-mode), 3D rendering. Keep desktop layout working
(check 1280x760 too) and all panels reachable by keyboard with visible focus.

Verify. Build, capture before (an untouched build of main) and after into /tmp/cuby-shots/$TASK/{before,after}/ on
--phone --q low (UI work doesn't need the medium tier; faster) for: aspen hero + aerial, la-rebuild hero + interior,
desert-694 hero + interior, desert-1118 hero + interior, woodland-modern hero + interior + night, each right after a
chip click so the selection state is visible. Actions example (view.cjs awaits async evals; build the JSON in a small
python3 script to avoid shell quoting): [{"shot":"<O>/<H>-hero.png"},{"click":".chip:last-child"},{"wait":7000},
{"shot":"<O>/<H>-lastchip.png"},{"eval":"engine.nav.jumpTo(engine.spec.views.find(v=>v.id==='aerial'),{immediate:true});
1"},{"wait":7000},{"shot":"<O>/<H>-aerial.png"},{"eval":"engine.nav.jumpTo(engine.spec.views.find(v=>v.mode==='walk'),
{immediate:true}); 1"},{"wait":9000},{"shot":"<O>/<H>-interior.png"}], run with
xvfb-run -a -s "-screen 0 1600x1000x24" node ../tools/view.cjs --dist /tmp/cuby-dist/$TASK --home <H> --view hero
--phone --q low --settle 8000 --fps 300 --actions "$(python3 acts.py <H> <O>)". Also a touch-walk sequence with
{"touch":...} frames showing the floating stick appearing and disappearing, and desktop (no --phone) shots. Report
measured contrast ratios and chrome height before/after. gemini-qa the phone shots ("does this UI feel like a calm
premium product rather than a game HUD? is anything clipped, unreadable or inconsistent?"). npx tsc -b clean; run
npx vitest run src/test src/nav (views/tour) and anything you touch.
