The container restarted and stopped you; continue from your worktree (git status and git diff show your progress). OWNER UPDATE, it overrides the brief where they conflict.
The owner just looked at the published build on his phone (Canyon Modern exterior) and said: "Remove the i dots and info cards. Remove half the UI, especially the entire box second
from the bottom with views." Do this first, then finish and ship:

1. REMOVE HOTSPOTS FROM THE VIEWER COMPLETELY. No pins, no "i" dots, no info or detail cards, no "Points of interest" toggle, nothing that mentions them in Views, More, Present or the
   tour. The hotspot data may stay in the model but nothing renders and no control refers to it. Delete dead code and tests that only covered the removed UI (keep data serialisation tests).
2. REMOVE THE WHOLE "VIEWS" BOX from the main screen: the named-view chips (Terrace, Front, Porch, Aerial and the per-mode equivalents), the Views dropdown, previous/next, play, Rooms and Present row.
   Nothing may sit between the model and the bottom dock. Keep the functions reachable ONLY through the More menu (one "Views" item that opens a plain list, "Present", "Room labels" for plan
   views). No on-screen chip row in any mode.
3. KEEP the chrome at no more than half of the old footprint (your measurements already do): slim top line and the compact dock; wall view and Edit interior stay inside More.
4. KEEP the luxury colour wheel and the luxury skin work and finish them. The owner is waiting: ship within about 40 minutes. Drop remaining nice-to-haves, but the wheel must work on a phone,
   tsc, vitest, build, tools/qa-journey.cjs and tools/qa/embed-protocol.cjs must pass, and the public build must not contain LA Rebuild data.
5. Re-measure tools/qa/ui-footprint.cjs and update docs/ui-audit.md and the screenshots: Exterior, Walk in, Plan and Design on phone and desktop with NO Views box and NO dots or cards.
   End with the final report. Do not deploy, upload or push anything.
