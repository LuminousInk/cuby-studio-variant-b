TASK=la-rebuild-styles. Read tools/agents/COMMON.md first and follow it.
Context: LA Rebuild (src/model/homes/laRebuild.ts) is the plan the owner is building for a real client — go all out.
Source drawings: /root/.claude/uploads/a9a3d4d9-85a0-5dc5-b3f7-014c619c6af5/beee3ace-CUBY_-_House_for_LA_Rebuild_Program.pdf
(pdftoppm/pdftotext): first re-check walls, openings, room sizes and exterior against it and fix discrepancies.
Then: the Design panel's interior style for LA Rebuild must swap between 5 complete interior design styles, each with
its own furniture set (different models, not just colours), rugs, lighting fixtures, art, accessories, wall/floor/cabinet
palettes: California Modern, Japandi, Mid-Century Modern, Coastal, Warm Minimal/Organic. Implement styles as data
(per-room furniture inventories + materials) driven through our layout solver so every style is laid out properly in
every room; smooth transition when switching. Also give LA Rebuild premium touches: detailed staging, landscape design
for a real LA lot (drought-tolerant planting, DG paths, outdoor living), photo-mode presets and a tour tailored to it,
and brochure pages per style. Verify every room in every style (phone + desktop contact sheets), lint clean,
gemini-qa per style "does this read as a professionally designed interior in style X?".
