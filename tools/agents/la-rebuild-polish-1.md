TASK=la-rebuild-polish-1. Read tools/agents/COMMON.md first and follow it.

## Context
LA Rebuild is a REAL CLIENT project (Cuby fire rebuild). It has five swappable interior styles: California Modern,
Japandi, Mid-Century Modern, Coastal, Warm Minimal / Organic (live/src/model/homes/laRebuildStyles.ts and friends).
A six-reviewer design + code review (senior interior designer / 3D art director / engineer), with skeptical
verification, produced 111 findings with concrete fixes: tools/agents/la-rebuild-polish-findings.json (fields: id,
severity P0/P1/P2, category, styles, views, observation, why, fix, evidence, verdict, verifier_note). Screenshots the
review looked at are in /tmp/cuby-shots/la-rebuild-styles/final/ (desktop-/phone-<style>-<view>.jpg, contact sheets).
Verdicts: "confirmed" = independently re-checked; "unverified"/"uncertain" = the verifier did not run (usage limit) —
treat those as strong hypotheses: confirm in code/screenshots before fixing, skip if wrong and say so in your report.
Where a verifier_note corrects the fix (e.g. closet wardrobe length must be <= 1.55 m), follow the verifier_note.

IMPORTANT: three tasks merged AFTER the review: lighting-parity (baked fill; LA Rebuild keeps live fill because styles
swap furniture), sims-buildbuy (3D furniture placement, Keep/Discard edits on style switch) and exterior-realism.
Some findings may already be fixed or have moved. Start by re-capturing the 5-style contact sheet (desktop + phone,
all views) on current main, so you fix what is actually broken now.

## Scope of THIS task: every P0 and every P1 finding (≈62 items). P2 items are a later task — do them only if trivial
and in a file you are already editing.
Work in this order (dedupe overlapping findings as you go):
1. Global, all styles: the blue cast on up-facing soft goods/tops (CAM-03 and duplicates — fix the cause, verify rug
   pixels hue within ±10° of the authored colour); floors that never change per style (LA-03, WMO-03, MCM-05, COA-02,
   JAP-04 …: each style gets its own floor material); camera views (closet CAM-01/LA-01, COA-12, WMO-02, LA-07..10,
   JAP-02, MCM-13, CAM-14); bugs (LA-02, CAM-04 white-plastic oak nightstands, CAM-10, MCM-11, COA-13, WMO-12, WMO-14,
   LA-19).
2. Per-style identity, one style at a time (California Modern, Japandi, Mid-Century Modern, Coastal, Warm Minimal):
   palette/material/furniture/light-fixture/art/textile/window-treatment P1 items, e.g. CAM-02 SheenChair pink velvet
   -> modern_arm_chair_01 from Variant A, MCM-01/02 walnut that renders grey and black "saddle" leather, WMO-01 pink
   "putty" cabinetry, JAP-08 forced-procedural Japandi furniture (use Variant A's CC BY models where they fit, with
   credits), COA-04/06.
3. UI LA-18 and the remaining P1 layout/other items.
Asset rules: CC0 / CC BY only, credits in the existing credits files/panel; at most +12 artifact files (now ~275 of
512); prefer reusing Variant A assets already ported (grep live/public/assets and modelCredits.json).

## Acceptance
- New 5-style x principal-rooms contact sheet (desktop 1600x1000 + phone) where a non-designer can name each style.
  Put BEFORE and AFTER sheets side by side in your report, plus every view of the closet and garage.
- Gemini critique of the AFTER sheet ("for each row, which interior style is this and how photoreal 1-10?").
- Every P0/P1 id listed in the report as fixed / already fixed upstream / refuted (with reason) / deferred (why).
- tsc clean; vitest (la-rebuild-styles, viewspots, staging, materials goldens, lightmaps, editor history/buildbuy)
  green; goldens regenerated only where intended; phone low/medium draw calls within +10% vs main.
