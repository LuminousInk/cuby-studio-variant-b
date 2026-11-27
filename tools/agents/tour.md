TASK=tour. Read tools/agents/COMMON.md first and follow it.
Goal: a one-tap cinematic guided tour of each home — the "wow" demo: the camera glides from an aerial establishing
shot down to the entry, through the great room and kitchen to the view deck and primary suite, with short elegant
captions (room name + one line), finishing on a golden-hour hero shot.
Lean on: yomotsu/camera-controls (already integrated in src/nav/Navigator.ts) and three.js CatmullRomCurve3 /
smooth easing (Theatre.js-style keyframes in code); the existing views in each spec; time-of-day (Engine.setHour)
for a subtle sunset during the tour.
Do: tour path generation per home from its views (exterior → walk views), collision-free in interiors (walk through
doorways: use room/opening data from the spec), speed ~3-4 s per stop with gentle holds, captions in the glass UI,
Play/Pause/Skip controls, works on phones, still-frame accumulation off while moving. Verify by recording frames
along the tour (screenshots every ~1.5 s) for 2 homes and checking for wall clipping; gemini-qa on a contact sheet.
