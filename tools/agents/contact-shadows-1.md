TASK=contact-shadows-1. Read tools/agents/COMMON.md first.
Two independent Gemini art-director reviews of the furniture work (furniture-populate-3 and interior-life-1, both scored 3.5/10) say the same thing: furniture "sits on top of the floor and rugs like a digital overlay",
with no contact shadows under sofas, armchairs, coffee tables, stools and beds, and duvets/rugs too bright and flat. The review screenshots come from the low tier (software GL, AO off), but phones and mid-range PCs
also run the medium tier with cheap AO, so contact grounding must not depend on the expensive AO pass. Fix this on EVERY tier without adding draw-call cost to speak of.

## Do
1. AUDIT: live/src/furniture/contactShadows.ts, engine AO settings per tier (engine/quality.ts, engine/post.ts), how contact shadows are added for furniture and rugs today, and why they are not visible in the review
   screenshots (low tier, medium tier, high tier, phone and desktop, day and golden light). Render a fixed set of six views (great room, kitchen island with stools, primary bedroom, dining, outdoor lounge, one LA Rebuild
   room in the private build only) on all three tiers and write the findings down.
2. GROUNDING: give every furniture piece a soft, physically plausible contact shadow that works on all tiers: a baked blob/ellipse or footprint-derived soft decal under the piece (size and softness from its bounding box and
   height, darker and tighter at the legs or base contact, lighter and wider further out), a second tighter dark core where legs/base touch, correct on rugs (shadow darkens the rug pile, not drawn below it) and on stairs/
   uneven floors if present; instanced and batched (no per-piece draw call: merge into one shared mesh or atlas per room), lightmap-aware (do not double-darken areas already baked), time-of-day aware (softer and
   warmer in golden light, nearly invisible at night), and off when the piece is moved or hidden. Beds, sofas, tables, chairs, stools, lamps, plants, rugs under furniture legs, appliances and cabinets all get proportionate shadows.
3. TEXTILES: cap pure-white textile albedo (duvets, sheets, towels, white rugs and sofas) at about 0.82-0.85 so folds, pile and contact read; check linen and boucle sheen does not blow out under sun and golden light.
4. VERIFY with blind A/B (tools/gemini-ab.mjs or tools/gemini-qa.mjs when it answers, else careful side-by-side): the same six views before and after on low, medium and high tiers; measure draw calls, triangles and median
   frame time (tools/qa/perf-layers.cjs and perf-stages.cjs): cost at most +1 percent on the integrated tier and no extra draw calls beyond one merged mesh per room. tools/qa/interior-validate.mjs stays at zero errors.

## Constraints
- Artifact only: no network at runtime, no WASM, no deploys, no pushes. Public build must not contain LA Rebuild data. Do not touch the UI chrome, the site folder, tools/stills or tools/panos.
## Acceptance
- /tmp/cuby-shots/contact-shadows-1/: before/after contact sheets per tier (phone and desktop, day and golden), the perf table, A/B results, a plain statement of what still looks ungrounded. tsc, vitest, build green; tools/qa-journey.cjs passes.
