# Show one storey at a time in live Plan

Aspen's live overhead Plan shows upper floors and platforms above lower rooms while projecting room labels from both storeys. The lower-suite names appear over the deck. Spacing the labels makes the phone view legible but leaves the floor association ambiguous. The 2D editor already provides a per-level plan selector.

- Reproduce in Aspen on phone low by selecting Plan at 17.5 h. Compare [live Plan](/tmp/cuby-shots/qa-sweep/before/phone-low/aspen/plan.png) and the [editor Main level](/tmp/cuby-shots/qa-sweep/before/phone-low/aspen/editor.png). In the editor, select the lower level to see which lower rooms are hidden in the live view.
- Start at `Engine.applyModeVisibility` and `PlanLabels` in `ui/App.tsx`. The clipping plane uses the first level elevation. The label overlay projects all room floors. Group or filter by level consistently across walls, floors, furniture, lightmap receiver meshes, platforms and labels.
- Expose a compact level control for multilevel plans. Keep the floor selector out of the single-level homes. Verify Aspen main and lower levels on phone and desktop with the correct geometry and labels, then exit to Walk and Exterior and confirm that the complete scene returns. Verify zoom, the editor's existing level selector and photo mode.
