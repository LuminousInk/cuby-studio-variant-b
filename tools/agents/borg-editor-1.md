TASK=borg-editor-1. Read tools/agents/COMMON.md, tools/agents/borg-rules.md, docs/borg/TRIAGE.md and docs/borg/pascal-gap.md first.
(pascal-gap.md is a cheaper-model digest; verify its claims in the code. Reference repo: /home/user/research/borg/05-pascal-editor, MIT.)

## Goal
Upgrade the drawing/editing experience of "Start from scratch" with the best of Pascal Editor, without bloating the app or breaking what
exists (editor/EditorPanel.tsx, PlanCanvas.tsx, drawingImport.ts, FurnitureCatalog.tsx, undo, save, SweetHome import, plan import).

## Do
1. Re-rank the gaps in pascal-gap.md yourself (value for homebuyers who draw a house and for architects, effort, risk) and implement the
   top FIVE that fit this repo's architecture. Expected candidates (confirm by reading both codebases): snapping and alignment guides
   with typed-length wall entry; room/zone auto-detection from walls (rooms update as walls change); ceiling and roof tools or a better
   roof editor; stairs; levels panel (add/duplicate/reorder levels); on-canvas measurement/dimension labels; item placement on
   floor/wall surfaces with validity feedback; multi-select and copy/paste. Skip anything that needs a framework swap.
2. Adapt Pascal code only where it is self-contained and clearly better than writing it again (MIT; keep headers; THIRD_PARTY_NOTICES.md
   entries with file paths and commit d1a23f1). Otherwise implement in our style from the idea.
3. Everything must work on phone (44 px targets, touch snapping, no hover-only affordances), keep the glass UI styling, be undoable as
   single history steps, round-trip through HomeSpec save/load and the .arch / export tasks if they have merged (check main).
4. Keep first-load weight unchanged (lazy editor chunk), no new per-frame work in the 3D view, phone draw calls unchanged.

## Acceptance
- Playwright scripts + screenshots (/tmp/cuby-shots/borg-editor-1/): draw a house from scratch on desktop and on the iPhone-13 profile
  using the new tools, undo/redo, save and reload. Look at every image.
- Unit tests for the new geometry/snapping logic; existing editor tests, tsc, vitest, build and headed smoke green.
- A short report listing what was adopted, what was skipped and why, and the notices added. Artifact < 300 files; LA stays private-only.
