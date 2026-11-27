TASK=qa-sweep. Read tools/agents/COMMON.md first and follow it.
Goal: find and fix the remaining things that make it look fake or broken. Systematically capture every home × every
view × (phone low, desktop high) × (12 h, 17.5 h, 22 h), plus the editor, plan view, collection browser and photo
mode; inspect every image yourself and with gemini-qa; list issues (floating or intersecting objects, z-fighting,
light leaks, wrong scale, clipped cameras, UI overlaps/unreadable text, console errors, slow spots). Fix everything
small and safe yourself; for large items write precise follow-up briefs into tools/agents/followup-<name>.md.
Report the issue list with before/after evidence.
