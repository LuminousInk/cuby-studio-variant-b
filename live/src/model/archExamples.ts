export const archExamples = [
  { name: '1-bed cottage', source: `plan "Garden Cottage" {
  units mm
  height 2900
  dims auto overall
  wall id=north exterior thickness 240 { (0,0) (8600,0) }
  wall id=east exterior thickness 240 { (8600,0) (8600,7600) }
  wall id=south exterior thickness 240 { (8600,7600) (0,7600) }
  wall id=west exterior thickness 240 { (0,7600) (0,0) }
  wall id=spine partition thickness 120 { (4900,0) (4900,7600) }
  wall id=bath_wall partition thickness 120 { (4900,4600) (8600,4600) }

  room id=living at (0,2800) size 4900x4800 label "Living" uses living floor timber
  room id=kitchen at (0,0) size 4900x2800 label "Kitchen" uses kitchen floor timber
  room id=bedroom at (4900,0) size 3700x4600 label "Bedroom" uses bedroom floor timber
  room id=bath at (4900,4600) size 3700x3000 label "Bath" uses bath floor tile

  door id=entry on south at 4700 width 950 swing in
  door id=bed_door on spine at 3650 width 900 swing into bedroom
  door id=bath_door on spine at 6000 width 850 swing into bath
  window id=kitchen_light on north at 2400 width 1800 sill 1050 head 2250
  window id=bed_light on north at 6700 width 1500
  window id=living_light on west at 2300 width 2100
  window id=bath_light on east at 6100 width 750 sill 1450
  dim (0,7600)->(8600,7600) offset -700
} # cuby {"interior":"light-oak"}` },
  { name: '3-bed single-story', source: `plan "Meadow House" {
  units mm
  height 3000
  dims auto overall
  wall id=shell exterior thickness 260 { (0,0) (13400,0) (13400,9300) (0,9300) close }
  wall id=bed_wall partition thickness 120 { (0,3400) (13400,3400) }
  wall id=bed_split_a partition thickness 120 { (3700,0) (3700,3400) }
  wall id=bed_split_b partition thickness 120 { (7400,0) (7400,3400) }
  wall id=bath_wall partition thickness 120 { (10900,0) (10900,3400) }
  wall id=hall_wall partition thickness 120 { (0,4950) (13400,4950) }

  room id=primary at (0,0) size 3700x3400 label "Primary Bedroom" uses bedroom
  room id=bed_two at (3700,0) size 3700x3400 label "Bedroom 2" uses bedroom
  room id=bed_three at (7400,0) size 3500x3400 label "Bedroom 3" uses bedroom
  room id=bath at (10900,0) size 2500x3400 label "Bath" uses bath floor tile
  room id=hall at (0,3400) size 13400x1550 label "Gallery Hall" uses hall
  room id=living at (0,4950) size 6100x4350 label "Living" uses living
  room id=dining at (6100,4950) size 3300x4350 label "Dining" uses dining
  room id=kitchen at (9400,4950) size 4000x4350 label "Kitchen" uses kitchen

  door id=entry on shell at 29500 width 1000 swing in
  opening id=hall_open on hall_wall at 5600 width 1800 head 2400
  door id=primary_door on bed_wall at 2750 width 880 swing into primary
  door id=bed_two_door on bed_wall at 4900 width 880 swing into bed_two
  door id=bed_three_door on bed_wall at 8500 width 880 swing into bed_three
  door id=bath_door on bed_wall at 12000 width 850 swing into bath
  window id=primary_light on shell at 1700 width 1700
  window id=bed_two_light on shell at 5500 width 1500
  window id=bed_three_light on shell at 9200 width 1500
  window id=bath_light on shell at 12200 width 700 sill 1450
  door id=patio glazed_sliding on shell at 28200 width 1500 head 2300
  window id=kitchen_light on shell at 20200 width 1750 sill 1050
} # cuby {"interior":"clay-oak"}` },
  { name: '2-story courtyard', source: `plan "Courtyard House" {
  units mm
  dims auto overall
  level 1 "Ground floor" height 3000 clear 2750 {
    wall id=shell exterior thickness 240 { (0,0) (12000,0) (12000,9400) (8000,9400) (8000,4000) (4000,4000) (4000,9400) (0,9400) close }
    wall id=office_wall partition thickness 120 { (0,4000) (4000,4000) }
    wall id=entry_wall partition thickness 120 { (8000,4000) (12000,4000) }
    room id=living at (0,0) size 7800x4000 label "Living" uses living
    room id=kitchen at (7800,0) size 4200x4000 label "Kitchen" uses kitchen
    room id=office at (0,4000) size 4000x5400 label "Study" uses office
    room id=hall at (8000,4000) size 4000x5400 label "Entry and Stair" uses entry # cuby {"ceiling":"open"}
    door id=entry on shell at 23200 width 980 swing into hall
    door id=court_slider glazed_sliding on shell at 32700 width 2200 head 2350
    door id=office_door on office_wall at 2650 width 880 swing into office
    opening id=hall_open on entry_wall at 2600 width 1250 head 2350
    window id=living_light on shell at 4300 width 2100
    window id=kitchen_light on shell at 9500 width 1700 sill 1050
    window id=office_light on shell at 41600 width 1850
    stair id=stair at (8150,5350) size 950x3450 dir up
  }
  level 2 "Upper floor" height 2950 slab 250 clear 2700 {
    wall id=shell exterior thickness 240 { (8000,4000) (12000,4000) (12000,9400) (8000,9400) (8000,5350) close }
    wall id=bath_wall partition thickness 120 { (9100,7550) (12000,7550) }
    wall id=bed_wall partition thickness 120 { (9100,5350) (9100,9400) }
    wall id=landing_wall partition thickness 120 { (9100,5350) (12000,5350) }
    room id=landing at (8000,4000) size 4000x1350 label "Landing" uses hall
    room id=bed at (9100,5350) size 2900x2200 label "Bedroom" uses bedroom
    room id=bath at (9100,7550) size 2900x1850 label "Bath" uses bath floor tile
    void id=stairwell at (8150,5350) size 950x3450
    door id=bed_door on landing_wall at 1400 width 850 swing into bed
    door id=bath_door on bath_wall at 2000 width 820 swing into bath
    window id=bed_light on shell at 6200 width 1500
    window id=bath_light on shell at 8450 width 700 sill 1450
  }
} # cuby {"interior":"walnut"}` },
]

export const archPrompt = `Help me design a home for Cuby Studio. Ask me about lot size and orientation, number of beds and baths, and the architectural and interior style first. Confirm the brief, then give me one complete .arch plan inside a code block.

Use this offline ArchLang subset:
- Use millimetres. Coordinates are (x,z), with x toward the right and z toward the bottom of the plan. Use “plan "Name" {” and close with “}”.
- Start with “units mm” and “dims auto overall”. Write “height 2900” for floor-to-floor height. For multiple floors use “level 1 "Ground floor" height 3000 clear 2750 { … }”, then “level 2 "Upper floor" height 2950 slab 250 clear 2700 { … }”. Put all geometry inside its level. Clear height is measured above the floor.
- Walls run along their centre-lines. Use “wall id=north exterior thickness 240 { (0,0) (8000,0) }”. Use “partition thickness 120” for interior walls. A closed outline can end with “close”. Define shared walls once. Use names beginning with a letter and unique IDs on each floor.
- Rooms use “room id=bed at (0,0) size 4000x3500 label "Bedroom" uses bedroom floor timber”. Or write “polygon” followed by ordered corners instead of “at … size …”. Room uses include living, kitchen, dining, bedroom, bath, hall, storage, garage, office, utility, gym and entry. Floor options are timber, tile, stone, concrete, carpeting and deck.
- Define “door id=entry on north at 2000 width 950 swing in”, “door id=patio glazed_sliding on south at 50% width 1800 head 2300”, “window id=light on north at 5000 width 1600 sill 900 head 2100”, or “opening id=passage on partition_wall at center width 1200 head 2300”. A distance is measured from the first point on the host wall along its run, to the opening centre. For hinged doors use “swing into bedroom” to point toward a room. Keep the entire opening within one straight segment and clear of other openings.
- For stairs write “stair id=stair at (1000,1000) size 950x3450 dir up”, where the footprint is top-left and the stair climbs toward the smaller coordinate. Use a corresponding “void id=stairwell at (1000,1000) size 950x3450” on the upper level. Give the landing an unobstructed route into the upper rooms.
- Optional dimensions use “dim (0,0)->(8000,0) offset 600”. Optional interior palette goes on the same line as the plan's closing brace: # cuby {"interior":"walnut"}. The palettes are light-oak, walnut, ash and clay-oak.
- Use explicit geometry. Keep rooms inside the shell, provide a reachable exterior entrance and an unobstructed passage into each enclosed room, and give bedrooms daylight. Check that the plan fits in the lot. Cuby supplies flat roofs, an exterior finish and camera views. I will use Furnish rooms in Cuby.

Example 1
${archExamples[0].source}

Example 2
${archExamples[2].source}
`
