# Bring Aspen's exposed viewpoints within the phone render budget

The baseline phone-low matrix at 17.5 h exceeds the budget in `perf.md` on Aspen Entry, Deck and Aerial. The sweep uses headed Chromium with a software GPU. Use its geometry counts to reproduce the load and profile frame time again on actual phone hardware.

| View | Draw calls | Triangles |
| --- | ---: | ---: |
| Walk-out | 239 | 644,287 |
| Entry | 267 | 670,142 |
| Deck | 263 | 670,936 |
| Aerial | 276 | 702,909 |

Entering Aspen's Master Bedroom also reached 951 draw calls across all passes while its room probe was being refreshed, then returned to 189 draws in the recorded settled frame. Entry, Deck, Aerial and Master Bedroom stress different parts of the budget.

The corrected portrait Walk-out at 12 h keeps the full façade in frame and increases the steady draw to 273 calls and 697,881 triangles. Use the wider verified composition when rechecking this budget.

- Reproduce with the production build, `tools/view.cjs --phone --q low --profile` and the same views. Matrix screenshots and raw measurements are under `/tmp/cuby-shots/qa-sweep/before/phone-low/aspen/` and `/tmp/cuby-shots/qa-sweep/before/phone-low/capture.jsonl`.
- Separate settled scene work from the shadow refresh and the first current-room probe capture. Start with vegetation and lawn draw groups in the exterior passes and the largest visible furniture or glazing batches in the master. Inspect terrain and near retaining details at the same time to keep the hillside character and walk-out profile.
- Coordinate with the existing `perf-final.md` work. Verify the specified ceilings of 250 calls and 600,000 triangles outdoors and 150 calls indoors. Compare still frames and an interactive view change and time scrub, and record the top costly groups and before/after numbers. Keep material and silhouette quality at the same viewpoints.
