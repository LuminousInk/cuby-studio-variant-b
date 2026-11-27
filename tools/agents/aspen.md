TASK=aspen. Read tools/agents/COMMON.md first and follow it.

Goal: add the architect's "Aspen" design as a complete, beautiful home in the collection, on a sloped Palisades lot.
The attached images are pages of the architect's PDF (/root/.claude/uploads/a9a3d4d9-85a0-5dc5-b3f7-014c619c6af5/94672f22-08_Cuby_-_Aspen_Renderings_Custom.pdf;
`pdftoppm -r 100 -f N -l N -x X -y Y -W W -H H -png` renders sharper crops, `pdftotext -layout` gives dimension text).
A previous agent was interrupted while writing src/model/homes/aspen.ts — it is partial and unreviewed; finish or rewrite it.

From the drawings: overall 111'-4" wide (29'-10" + 30'-11" + 50'-6"). Main floor: GREAT ROOM + KITCHEN 1217 SF (island
with 4 stools, dining for 8, sofa group, lounge chairs); north entry FOYER 78, LAUNDRY 60, POWDER 21, COAT CLOSET 96 with
an entry stoop; east 4-CAR GARAGE 1056 SF (~50'x21'-11"), OFFICE 275, GYM 275, HALL with stair down; west wing
BEDROOM #3 163, BATH #2 49, BEDROOM #2 147, HALL 124 with stair down, MASTER BEDROOM 145 + CLOSET 26 + MASTER BATH 31;
far west an ADU rotated ~20° (LIVING 267, BATH #3 60, BEDROOM #4 199) with its own entry; south of the great room a
DECK 1181 SF (dining for 8, two loungers, hot tub, horizontal railing) over the lower level. Lower floor (finish
-9'-2"): two suites 30'-10" x 21'-0", 13'-9" apart (BEDROOM #5 / #6 519 SF each with WC, freestanding tub, double
vanity, walk-in closet, bed, two lounge chairs, stair up). Roofs low-slope shed/flat at +14'-3" / +15'-7", garage
+12'-8", thin dark fascia. Cladding: charcoal insulated metal panels alternating with warm cedar-tone vertical panels;
tall black-framed windows; horizontal-rail deck. The lower level walks out downhill under the deck.

Do: complete HomeSpec (id 'aspen', name 'Aspen', collection 'Pacific Palisades', facts 6 bed / 5.5 bath / 4,375 SF /
111' wide / 2 stories / extras 4-car garage 1,056 SF, deck 1,181 SF, ADU 526 SF), two levels (main 0, lower -2.79 m),
walls + openings matching the drawings, rooms, roofs, deck platform with stairs and railing, lights, views (hero from
downhill showing the walk-out and deck, front/entry, aerial looking downhill toward the ocean, walk views: great,
kitchen, master, lower suite), furniture laid out like a designer would (beds on solid walls with nightstands both
sides, sofa groups facing a focal point on a rug, 0.9 m paths), and a sloped Palisades site like the other homes
(`slope`, `ocean: true`, Palisades planting species from the other specs). The terrain must actually drop ~2.8 m across
the house so the lower suites walk out at grade on the deck side while the entry/garage side is at grade: if
src/landscape/terrain.ts hillside() can't do that, add an OPTIONAL SiteSpec.slope field implemented so other homes'
terrain is byte-identical when it is absent. 'aspen' goes second in ORDER in src/model/homes/index.ts. Add
src/test/lint-aspen.test.ts + brief-aspen.test.ts modelled on la-rebuild's, lint violations <= 3, add "aspen" to
src/test/lint-budget.json. Card thumbnail public/assets/thumbs/aspen.webp (800x500, like the others; capture with
view.cjs + sharp/PIL, UI hidden with --qs 'ui=0').

Verify every view with screenshots (house not floating or buried, walls meeting roofs, deck meeting the walk-out),
gemini-qa on hero/aerial/great, fix what is wrong.
