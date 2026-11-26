You are restyling the UI of a Vite + React 19 + TypeScript WebGL home configurator (this directory). The owner wants: "no black text or icons, just white on liquid glass".

Scope: src/ui/styles.css, and src/ui/*.tsx ONLY where a component hard-codes a colour. Do not change layout, sizes, spacing, class names, behaviour or any file outside src/ui. Never run git.

Target look ("liquid glass", like iOS 26 / visionOS controls floating over a 3D scene):
1. Define tokens on :root and use them everywhere:
   --glass: linear-gradient(135deg, rgba(255,255,255,0.18), rgba(255,255,255,0.06));
   --glass-strong: linear-gradient(135deg, rgba(255,255,255,0.34), rgba(255,255,255,0.14));
   --glass-border: rgba(255,255,255,0.30);
   --glass-border-strong: rgba(255,255,255,0.62);
   --glass-shadow: inset 0 1px 0 rgba(255,255,255,0.40), inset 0 -1px 0 rgba(255,255,255,0.06), 0 10px 30px rgba(0,0,0,0.22);
   --glass-blur: blur(22px) saturate(185%);
   --text: #ffffff; --text-dim: rgba(255,255,255,0.74);
2. Every panel, card, bar, chip, button, sheet and pill: background var(--glass), border 1px solid var(--glass-border), box-shadow var(--glass-shadow), backdrop-filter and -webkit-backdrop-filter var(--glass-blur). Replace the current dark translucent fills (rgba(20,…)/rgba(0,0,0,…)/#1x1x1x-ish backgrounds) with glass.
3. ALL text and icons white (var(--text) or var(--text-dim) for secondary labels). Icons use currentColor. Add `text-shadow: 0 1px 2px rgba(0,0,0,0.35)` on body-level UI text so white stays legible over bright sky.
4. Active / selected / primary states (.on, .primary, .badge, selected thumbs, toggles) must NOT be a solid white fill with dark (#111) text any more. Use var(--glass-strong) + border var(--glass-border-strong) + white text + a soft glow `0 0 0 1px rgba(255,255,255,0.25), 0 6px 22px rgba(255,255,255,0.12)`. Search for every `color: #111`, `color: #000`, dark hex colours and `background: var(--text)` / `background: #fff` and convert them.
5. Range sliders: glass track, white thumb with subtle shadow. Inputs/selects: glass background, white text, white placeholder at 60% opacity.
6. Keep any warning/error colours but make their text white.
7. Keep it performant: no extra DOM, no animations beyond existing transitions.

When done: run `npx tsc -b` (must print nothing) and `npx vite build --outDir /tmp/claude-0/-home-user/a9a3d4d9-85a0-5dc5-b3f7-014c619c6af5/scratchpad/dist-ui --emptyOutDir` (must succeed). Then run `grep -nE "#111|#000|color: *#[0-3][0-9a-f]{2}\b|color: *black" src/ui/styles.css src/ui/*.tsx` and fix anything left that is a dark text/icon colour. Finish with a short summary of what you changed.
