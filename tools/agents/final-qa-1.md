TASK=final-qa-1. Read tools/agents/COMMON.md and docs/OVERNIGHT.md first. This is the last task of the overnight program: a full quality sweep of the merged app, the fixes that matter most, and the
owner's morning report. The owner asked for "a total and complete overhaul ... the best 3D design studio the world has ever seen ... knock my socks off in the morning."

## Do
1. SWEEP. For every home (woodland-modern, aspen, modern-farmhouse, desert-694, desert-1118 public, and la-rebuild in the private build) on phone 390x844 (and 360x640) and desktop 1440x900:
   load, Exterior, Walk in (every main room), Plan, Design sheet (every tab, picker usable, wheel, finishes, packages, options, compare, review), Tour, 360 tour, sun study, share, export,
   Start from scratch / editor, time-of-day, undo/redo, home switching, landing. Capture screenshots and console logs; look at EVERY image yourself and write docs/final-qa.md (what you checked, what failed,
   what you fixed, what remains and why). Use tools/qa-journey.cjs, tools/qa/embed-protocol.cjs, tools/qa/interior-validate.mjs, tools/qa/ui-footprint.cjs, tools/qa/sheet-layout.cjs, perf-layers/perf-stages.
2. FIX the highest-impact problems you find (anything that looks broken, floating, cramped, clipped, ugly, slow or inconsistent), in small safe changes with tests. Prefer fixing rules over nudging. Do not
   start big new features. Do not touch tools/stills assets or the site folder unless a defect there is trivial and clearly broken.
3. ART DIRECTION. Run the UI review rubric (tools/agents/ui-review-rubric.md) and tools/gemini-qa.mjs (often 429s: then your own critique) on the hero views, the Design sheet and a room per home. Fix the top findings.
4. PERFORMANCE AND SIZE. Verify budgets: desktop integrated-tier frame ratios against the desktop-perf-2 report, phone draw calls and memory, load size per home, total artifact size (hard limits: 511 files,
   256 MB per version, 64 MB and 255 entries per publish) and write the exact publish plan (how many publishes, which files go in which) in docs/final-qa.md.
5. MORNING REPORT. Write docs/MORNING.md for the owner (plain language, short, no jargon): what is new, how to try each thing on the phone (where to tap), what changed from what they asked
   (checklist of every request in docs/OVERNIGHT.md with status), known gaps stated honestly, questions that need their decision, and what is deliberately NOT done (deploys, pushes). Include before/after
   images as relative links.

## Constraints
- Artifact only: no network at runtime, no WASM, no deploys, no uploads, no pushes. Public build must not contain LA Rebuild data. Keep every change small, tested and reversible.

## Acceptance
- /tmp/cuby-shots/final-qa-1/ with the sweep screenshots and logs; docs/final-qa.md and docs/MORNING.md written; tsc, vitest, build green; qa-journey and embed-protocol pass.
