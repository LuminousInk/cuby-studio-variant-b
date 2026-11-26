# Writing a Cuby Live home spec (`src/model/homes/<id>.ts`)

A home is one `HomeSpec` object (see `src/model/spec.ts`). `src/model/homes/woodland.ts` is the reference example.

## Coordinates
- Metres. 1 ft = 0.3048 m. `+x` = right/east, `+z` = toward the street / the front of the house (the side the main camera looks at), `y` up.
- Put the house roughly centred on x = 0, with the front wall around z = +3 … +5.
- Heights (`elevation`, roof `eave`/`ridge`, platform `top`, view `pos[1]`) are ABSOLUTE metres above the lawn (y = 0). A typical floor elevation is 0.45 – 0.9.

## Walls
- `corners` is a map id -> [x, z]. Walls connect two corner ids. Collinear walls may share corners (split a long wall into pieces to change cladding or to meet partitions).
- EXTERIOR walls need `outside` and `cladding`. RULE: list exterior walls going around the house as
  front-left -> front-right (east along the front), front-right -> back-right (north along the right side),
  back-right -> back-left (west along the back), back-left -> front-left (south along the left side).
  Walking that way the exterior is always on the RIGHT, so use `outside: 'right'` for every exterior wall.
  (Left normal of direction (dx,dz) is (dz,-dx).)
- Interior partitions: no `outside`, default thickness 0.12. Exterior default thickness 0.32.
- Every room edge must lie on a wall. T-junctions: split the long wall at the junction corner.
- Openings: `at` = distance from corner `a` along the wall to the opening CENTRE. `sill`/`head` are relative to the level floor.
  kinds: 'window' (panes, transom), 'slider' (glass sliding door, sill 0), 'door' (sill 0; interior doors are drawn open),
  'garage', 'opening' (cased opening, no door). Keep openings >= 0.15 m from wall ends and from each other.
- `cladding`: 'siding' (cedar boards), 'metal' (standing seam), 'stucco' (smooth render), 'stone' (travertine/limestone panels),
  'panel' (fibre-cement panels), 'concrete'.
- `claddingFrom` (absolute height): only for walls between a tall volume and a lower roof, so the part above the lower roof is cladded.

## Rooms
- `poly` = corner ids around the room. `kind`: living | kitchen | dining | bed | bath | hall | closet | garage | office | laundry | gym | entry.
- `floor`: wood (default) | tile (baths) | stone | concrete (garage) | carpet. `ceiling: 'vault'` follows the roof (great rooms).

## Levels / stairs (two-storey homes)
- Each level has its own corners/walls/rooms; the upper level `elevation` = lower elevation + ~3.0.
- Lower-level exterior walls automatically stop under the upper floor. Leave the stairwell OUT of the upper level's room polygons (the floor is only drawn inside rooms).
- `stairs` on the LOWER level: `{ id, from: [x,z] (bottom), to: [x,z] (top), width, rail }`; run length ≈ rise / 0.18 * 0.27 (≈ 4.5 m for 3 m).

## Roofs
- A roof covers a BUILDING rectangle (no overhang): centre `x,z`, width `w` (x), depth `d` (z).
- `eave` / `ridge` are absolute UNDERSIDE heights (= elevation + wall height). Walls under a roof grow to meet it automatically.
- `kind: 'shed'` + `dir` = the side it slopes DOWN toward ('n','s','e','w'); `ridge` = high edge, `eave` = low edge.
  `kind: 'gable'` + `dir: 'ns'` (ridge along z) or `'ew'` (ridge along x), optional `ridgeAt` 0..1. `kind: 'flat'`.
- `overhang: { n, s, e, w }` (0.3 – 0.7 typical, 0 where it meets another volume). `solar: { rows, cols, fromTop }`.
- Porch covers: a roof with `posts: [[x,z]...]`, `soffit: 'wood'`, small slope.

## Platforms
- Porches, decks, terraces: `poly` (plan points), `top` (absolute), `material` 'deck' | 'concrete' | 'stone' | 'pavers'.
- `stairs: [{ from: [x,z] on the platform edge, to: [x,z] on the ground ~0.28 m per step away, width, railing }]`.
- `railings: [edge indices]` (edge i goes poly[i] -> poly[i+1]); gaps are cut where stairs leave the edge.

## Furniture (`type`, `x`, `z` = footprint centre, `rot` degrees, 0 = faces +z / the front)
Footprints (w x d before rotation) — place items against walls by putting the centre at inner wall face + d/2:
sofa (p.len 2.4) len x 0.98 · armchair 0.85 x 0.85 · coffeeTable 1.25 x 0.7 · rug (p.len, p.wid) · mediaConsole 2.0 x 0.42 (p.tv true)
floorLamp 0.4 · tableLamp (set `y` = nightstand top = floor + 0.52) · fireplace (p.len 2.4, p.h 2.7) 0.35 deep · shelving 1.6 x 0.35
kitchenRun (p.len, p.sinkAt = sink x offset from the run centre, p.rangeAt, p.uppers 'shelves'|'cabinets'|'none') len x 0.64, back toward -z
island (p.len 2.6) len x 1.05 (seating on +z) · barStool 0.4 · diningSet (p.len 2.2, p.wid 0.95, p.chairs 6) (len+1.2) x (wid+1.2)
diningTable, diningChair · pendant (y: 'ceiling', p.style 'dome'|'globe'|'cone', p.drop)
bed (p.size 'queen' 1.76 x 2.2 | 'king' 2.09 x 2.2 | 'twin' 1.15 x 2.1; headboard at -z) · nightstand 0.5 x 0.4 · dresser 1.5 x 0.48 · bench 1.3 x 0.42 · desk 1.3 x 0.6 · wardrobe (p.len) len x 0.62
vanity (p.len, p.sinks) len x 0.52 (wall at -z) · toilet 0.38 x 0.7 (tank at -z) · tub 0.8 x 1.7 (long axis x; rot 90 to run along z) · shower (p.w, p.d) corner unit
outdoorSofa 2.1 x 0.86 · outdoorChair 0.86 · outdoorCoffeeTable 1.1 x 0.6 · planterUrn (p.h) · lowPlanter · plantPot (p.h) · art (p.w, p.h; `y` = bottom edge height, centre 0.02 off the wall, rot so it faces the room) · curtain (p.w, p.h)
GLB models: 'model:aircon', 'model:lounge_chair', 'model:dining_table_round', 'model:outdoor_set', 'model:potted_plant_a', 'model:potted_plant_b', 'model:cabinet'.
Rotation: rot 90 makes an item face +x, rot -90 faces -x, rot 180 faces -z. Keep doors, sliders and walk paths clear (0.9 m).

## Site
- `climate` woodland | coastal | desert | urban | alpine; `sky` 'golden' | 'day' | 'dusk'; `sunAzimuth` (deg, direction the sun comes FROM, from +z toward +x; -60 = front-left, 50 = front-right); `sunElevation` 8-20 for golden hour.
- `ground`: 'lawn' (grass + blades) | 'desert' (dry ground with rocks) | 'gravel'.
- `mounds` gentle terrain bumps. `beds`: plan polygons with ground 'mulch'|'pebbles'|'moss'|'gravel', density 0..1, plants from
  woodland: 'grassPlume', 'pineSmall', 'fern', 'moss', 'shrub', 'grass'; desert/dry: 'quiver' (aloe tree), 'rooibos', 'searsia' (shrub), 'othonna', 'succulent', 'didelta', 'grassPlume'.
- `trees`: species 'fir_big' | 'fir_medium' | 'fir_young' | 'pine_big' | 'pine_small' | 'tree_small' (deciduous). `forest` ring only for woodland sites.
- `paths`: stepping | pavers | gravel | concrete | drive.

## Finishes
`finishes: { siding, metal, stucco, roof, trim, frames, door, interior }`
siding: natural-cedar | smoked-oak | charcoal | weathered · metal/roof: charcoal | graphite | bronze | galvalume | sage | white
stucco: chalk | sand | greige | fog · trim: black | bronze | white · frames: black | bronze | white | wood · door: black | oak | rust | sage
interior: light-oak | walnut | ash. `finishOptions` lists the families the UI should offer for this home.

## Views
3-4 `orbit` views (exterior; camera 12-30 m away, 1.5-6 m high; one low hero view) and 3-5 `walk` views (inside rooms, `pos[1]` = floor elevation + 1.6, looking across the room toward windows). The first view is the default.
