TASK=ui-motion-1. Read tools/agents/COMMON.md and docs/references/design-links.md (sections 3 and 4: the ultra-luxury design-language spec and tasks T4, T6, T7, T8, T12, T13) first.
Runs AFTER ui-sheet-fix-2. Build on ui-luxury-1 (luxury.css tokens, fonts, chrome, wheel) and ui-sheet-fix-2 (bottom sheet). Owner: "ultra luxury home style", "knock my socks off".

## Do (in this order; each step measured and screenshotted)
1. MOTION SYSTEM (T6). `--ease-*` and `--dur-*` tokens and matching TypeScript constants (one expo-out curve cubic-bezier(.16,1,.3,1) for entrances, a soft in-out for scene changes;
   chrome 400-700 ms, scene changes 600-900 ms), retune live/src/ui/motion.tsx (springs critically damped: damping = 2*sqrt(stiffness*mass); no bounce, no overshoot) and replace ad hoc
   durations across the UI CSS with the tokens. Presence gating: every exiting panel or overlay becomes `inert` and `pointer-events: none` in the same commit its exit starts (audit all
   panels). A designed reduced-motion state (end states, crossfades only). Update motion.test.ts.
2. IDLE FADE AND HINT LINE (T4). The remaining chrome fades to about zero after 4 s without pointer or touch, returns on move or tap; hidden chrome is `inert` (no trapped clicks on the
   canvas). Replace GestureHints.tsx with one 10-11 px tracked-caps hint line at the bottom edge that fades after the first interaction and never returns in that session. Test the idle timer.
3. THIN LINE ICONS (T7). icons.tsx stroke from 1.6 to 1.25 at an 18 px default; check legibility at 44 px targets on a phone; remove icons no longer used; add missing glyphs by copying
   Lucide path data (ISC + MIT) with notices; no icon fonts, no lucide-react.
4. SCENE TRANSITIONS AND LOADING (T8). An aperture or crossfade overlay (clip-path or radial mask, 600-900 ms per half) for room-to-room, mode and home-to-home changes, with a slow
   crossfade under reduced motion; LoadingScene.tsx rebuilt as wordmark + a hairline champagne progress line + one tracked-caps status line, no spinner; blur-in thumbnail reveal; breathing
   skeletons; a FLIP expand from the home card to full bleed where the landing opens the configurator. Frame time and draw calls must not change.
5. NOTICES AND GUARDS (T12). THIRD_PARTY_NOTICES.md entries for every font/package/icon path added by ui-luxury-1 and this task (OFL for Cormorant Garamond and Geist or Inter, MIT for motion,
   ISC+MIT for Lucide paths, etc.) with the exact notice text; a script under tools/qa/ that fails if the production app build (and the site folder) contains fonts.googleapis.com,
   fonts.gstatic.com, a remote script or stylesheet, or a `.wasm` file introduced by these tasks; run it in your acceptance.
6. REVIEW RUBRIC (T13). tools/agents/ui-review-rubric.md: one page for the screenshot reviewer (counts of visible controls per mode, label contrast over bright sky, accent area under about
   10 percent, no bold weights in chrome, no overshoot, serif sizes, a touch path for every hover pattern). Then run the rubric yourself on every mode, phone and desktop, for two homes with
   tools/gemini-qa.mjs when it answers (it often 429s: then your own critique) and fix the top findings.

## Constraints
- Artifact only: no network at runtime, no WASM, no deploys, no pushes. Public build must not contain LA Rebuild data. Frame time, draw calls and bundle size must not grow noticeably
  (report the JS and CSS size delta; font payload stays within the 150 KB budget set by ui-luxury-1).
- Do not touch furniture/staging/catalog, groundMaterial/post/quality, the engine sky, or the site folder.

## Acceptance
- /tmp/cuby-shots/ui-motion-1/: before/after for every mode (phone and desktop), 12-frame sequences of the aperture transition, loading screen frames, idle fade frames, the size delta,
  the guard script output, and your rubric review with fixes. Look at every image; say plainly where it still falls short of ultra luxury.
- tsc, vitest, build green; tools/qa-journey.cjs and tools/qa/embed-protocol.cjs pass.
