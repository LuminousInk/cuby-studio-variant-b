# Layout brief: LA Rebuild (la-rebuild)

World plan coordinates in metres (x → east/right, z → south/front). Heights are absolute unless stated.

## Level 'main' (Main level), floor at y = 0.45, flat ceiling 2.70 m above the floor

### Rooms
- garage "Garage" (garage): x 0.07..3.46, z -3.00..3.39; polygon (0.07, 3.39) (3.46, 3.39) (3.46, 3.07) (3.46, -3.00) (0.07, -3.00)
- great "Kitchen & Living" (living, vaulted): x 3.46..11.37, z -3.00..3.07; polygon (3.46, 3.07) (11.37, 3.07) (11.37, 0.85) (11.37, -1.17) (11.37, -3.00) (3.46, -3.00)
- hall "Hall" (hall): x 11.37..13.96, z -1.17..0.85; polygon (11.37, 0.85) (13.96, 0.85) (13.96, -1.17) (12.53, -1.17) (11.37, -1.17)
- bath "Bath" (bath): x 13.96..15.59, z -1.95..0.85; polygon (13.96, 0.85) (15.59, 0.85) (15.59, -1.95) (13.96, -1.95) (13.96, -1.17)
- bedroom "Bedroom" (bed): x 11.37..15.59, z 0.85..3.07; polygon (11.37, 3.07) (15.59, 3.07) (15.59, 0.85) (13.96, 0.85) (11.37, 0.85)
- master "Primary Suite" (bed): x 12.53..15.59, z -5.98..-1.17; polygon (12.53, -1.17) (13.96, -1.17) (13.96, -1.95) (15.59, -1.95) (15.59, -5.98) (12.53, -5.98) (12.53, -3.00)
- closet "Primary Closet" (closet): x 11.37..12.53, z -3.00..-1.17; polygon (11.37, -1.17) (12.53, -1.17) (12.53, -3.00) (11.37, -3.00)

### Walls (centre lines; faces are ± thickness/2) and openings
- w-gar-front: garageFrontLeft (0.07, 3.39) → garageFrontRight (3.46, 3.39), length 3.40, thickness 0.13, exterior
  - garage gar-door: centre (1.76, 3.39), spans (0.31, 3.39)–(3.20, 3.39), sill 0.00, head 2.28 above floor
- w-gar-return: garageFrontRight (3.46, 3.39) → frontLeft (3.46, 3.07), length 0.32, thickness 0.27, exterior
- w-front-a: frontLeft (3.46, 3.07) → frontHall (11.37, 3.07), length 7.91, thickness 0.26, exterior
  - window k-win: centre (4.56, 3.07), spans (4.06, 3.07)–(5.06, 3.07), sill 1.10, head 2.30 above floor
  - window l-win-a: centre (8.02, 3.07), spans (7.03, 3.07)–(9.01, 3.07), sill 0.58, head 2.35 above floor
  - door entry: centre (10.55, 3.07), spans (10.05, 3.07)–(11.05, 3.07), sill 0.00, head 2.15 above floor
- w-front-bed: frontHall (11.37, 3.07) → frontRight (15.59, 3.07), length 4.22, thickness 0.26, exterior
  - window bed-win: centre (14.05, 3.07), spans (13.05, 3.07)–(15.05, 3.07), sill 0.83, head 2.35 above floor
- w-east-bed: frontRight (15.59, 3.07) → eastBedroom (15.59, 0.85), length 2.22, thickness 0.30, exterior
- w-east-bath: eastBedroom (15.59, 0.85) → eastBath (15.59, -1.95), length 2.80, thickness 0.30, exterior
- w-east-master: eastBath (15.59, -1.95) → rearRight (15.59, -5.98), length 4.03, thickness 0.30, exterior
- w-master-back: rearRight (15.59, -5.98) → rearPrimary (12.53, -5.98), length 3.06, thickness 0.28, exterior
  - window m-back-win: centre (14.10, -5.98), spans (15.08, -5.98)–(13.12, -5.98), sill 0.76, head 2.25 above floor
- w-master-west: rearPrimary (12.53, -5.98) → deckCorner (12.53, -3.00), length 2.98, thickness 0.27, exterior
  - slider m-slider: centre (12.53, -4.42), spans (12.53, -5.41)–(12.53, -3.43), sill 0.00, head 2.20 above floor
- w-back-closet: deckCorner (12.53, -3.00) → greatBack (11.37, -3.00), length 1.16, thickness 0.26, exterior
- w-back-living: greatBack (11.37, -3.00) → garageBackRight (3.46, -3.00), length 7.91, thickness 0.26, exterior
- w-back-garage: garageBackRight (3.46, -3.00) → garageBackLeft (0.07, -3.00), length 3.40, thickness 0.26, exterior
- w-west-garage: garageBackLeft (0.07, -3.00) → garageFrontLeft (0.07, 3.39), length 6.39, thickness 0.13, exterior
- i-garage: frontLeft (3.46, 3.07) → garageBackRight (3.46, -3.00), length 6.07, thickness 0.27, exterior
  - door man-door: centre (3.46, -1.96), spans (3.46, -1.49)–(3.46, -2.43), sill 0.00, head 2.10 above floor
- i-closet-west: greatBack (11.37, -3.00) → hallNorth (11.37, -1.17), length 1.83, thickness 0.19
- i-great-hall: hallNorth (11.37, -1.17) → hallSouth (11.37, 0.85), length 2.02, thickness 0.19
  - opening hall-passage: centre (11.37, -0.16), spans (11.37, -1.07)–(11.37, 0.76), sill 0.00, head 2.35 above floor
- i-bed-west: hallSouth (11.37, 0.85) → frontHall (11.37, 3.07), length 2.22, thickness 0.19
- i-closet-hall: hallNorth (11.37, -1.17) → closetMouth (12.53, -1.17), length 1.16, thickness 0.19
- i-primary-hall: closetMouth (12.53, -1.17) → bathDoorNorth (13.96, -1.17), length 1.43, thickness 0.19
  - door d-master: centre (13.23, -1.17), spans (12.79, -1.17)–(13.67, -1.17), sill 0.00, head 2.10 above floor
- i-closet: deckCorner (12.53, -3.00) → closetMouth (12.53, -1.17), length 1.83, thickness 0.27
  - opening closet-opening: centre (12.53, -2.09), spans (12.53, -2.54)–(12.53, -1.63), sill 0.00, head 2.18 above floor
- i-bath-north: bathNorth (13.96, -1.95) → eastBath (15.59, -1.95), length 1.63, thickness 0.19
- i-bath-upper: bathDoorNorth (13.96, -1.17) → bathNorth (13.96, -1.95), length 0.78, thickness 0.19
- i-bath-west: bathSouth (13.96, 0.85) → bathDoorNorth (13.96, -1.17), length 2.02, thickness 0.19
  - door d-bath: centre (13.96, 0.18), spans (13.96, 0.61)–(13.96, -0.24), sill 0.00, head 2.10 above floor
- i-bed-hall: bathSouth (13.96, 0.85) → hallSouth (11.37, 0.85), length 2.59, thickness 0.19
  - door d-bed: centre (12.10, 0.85), spans (12.58, 0.85)–(11.62, 0.85), sill 0.00, head 2.10 above floor
- i-bed-bath: eastBedroom (15.59, 0.85) → bathSouth (13.96, 0.85), length 1.63, thickness 0.19

## Platforms (decks / terraces)
- deck: top y 0.43, polygon (5.92, -3.12) (5.92, -6.57) (12.40, -6.57) (12.40, -3.12)
- landing: top y 0.42, polygon (9.77, 3.20) (9.77, 4.48) (11.15, 4.48) (11.15, 3.20)

## Room maps (20 cm cells; # wall, D door/opening, W window, letters = furniture (see legend), . open floor; x across, z down)

### Garage (level main) — map x -0.33..3.86, z -3.40..3.79; column ticks at whole metres (last digit of x shown)
```
        0    1    2    3
        |    |    |    |
 -3.3
 -3.1  ####################
 -2.9  ####################
 -2.7  ##bbbbb..........##
 -2.5  ##...............##
 -2.3  ##...............DD
 -2.1  ##...............DD
 -1.9  ##a..............DD
 -1.7  ##a..............DD
 -1.5  ##a..............DD
 -1.3  ##a..............##
 -1.1  ##a..............##c
 -0.9  ##a..............##c
 -0.7  ##a..............##c
 -0.5  ##a..............##c
 -0.3  ##...............##c
 -0.1  ##...............##c
  0.1  ##...............##c
  0.3  ##...............##c
  0.5  ##...............##c
  0.7  ##...............##c
  0.9  ##...............##c
  1.1  ##...............##c
  1.3  ##...............##c
  1.5  ##...............##c
  1.7  ##...............##c
  1.9  ##...............##c
  2.1  ##...............##c
  2.3  ##...............##c
  2.5  ##...............##c
  2.7  ##...............##
  2.9  ##...............###
  3.1  ##...............###
  3.3  ##DDDDDDDDDDDDDDD##
  3.5                   ##
  3.7
```
legend: a=shelves(shelving), b=garage-bench(bench), c=kitchen-run(kitchenRun)

### Kitchen & Living (level main) — map x 3.06..11.77, z -3.40..3.47; column ticks at whole metres (last digit of x shown)
```
      3    4    5    6    7    8    9    0    1
      |    |    |    |    |    |    |    |    |
 -3.3                                      xxx
 -3.1 ############################################
 -2.9 ############################################
 -2.7  ##........................hhhhhhhhh.....#ww
 -2.5  ##.................pp.....hhhhhhhhh.....#ww
 -2.3  DD.................pp.....hhhhhhhhh.....#ww
 -2.1  DD...............mmmmmmm................#ww
 -1.9  DD.............ooommummnnn..............#ww
 -1.7  DD.............ooommmmmnnn..............#ww
 -1.5  DD.................qq...................#ww
 -1.3  ##.................qq...................###
 -1.1  ##ccc......ddd...........k..............###
 -0.9  ##ccc......ddd........aakkkaaaaaaaaaaa..D
 -0.7  ##ccc......ddd........akkkkkaaaaaaaaaa..D
 -0.5  ##ccc......ddd.e......aakkkaaaaaaaaaaa..D b
 -0.3  ##ccc......ddd.e......aaakaaaaaaaaaaaa..D b
 -0.1  ##ccc......ddd........aaaaaajjjjjaaaaa..D b
  0.1  ##ccc......ddd........aaaaaajjjjjaaaaa..D
  0.3  ##ccc......ddd.f......aaaaaajjjjjaaaaa..D
  0.5  ##ccc......ddd.f......aaaaaaaaaaaaaaaa..D
  0.7  ##ccc......ddd........aaaaaaaaaaaaaaaa..D
  0.9  ##ccc......ddd.g......aaaaaaaaaaaaaaaa..##D
  1.1  ##ccc......ddd.g......aaaiiiiiiiiiiiaa..#
  1.3  ##ccc......ddd........aaaiiiiiiiiiiiaa..#
  1.5  ##ccc......ddd........s..iiiiiiiiiii....#
  1.7  ##ccc......ddd........s..iiiiiiiiiii....#
  1.9  ##ccc......ddd...........iiiiiiiiiii....#
  2.1  ##ccc......ddd..........................#
  2.3  ##ccc......ddd......rrrr................#vv
  2.5  ##ccc......ddd......rrrr......ll........#vv
  2.7  ##.........ddd......rrrr......ll........#vv
  2.9  ####WWWWW##########WWWWWWWWWW#####DDDDD####
  3.1  ####WWWWW##########WWWWWWWWWW#####DDDDD####
  3.3 D##
  3.5  ##
```
legend: a=living-rug(rug), b=hall-runner(rug), c=kitchen-run(kitchenRun), d=peninsula(island), e=stool-0(barStool), f=stool-1(barStool), g=stool-2(barStool), h=fireplace(fireplace), i=sofa(sofa), j=coffee(coffeeTable), k=lounge(armchair), l=living-lamp(floorLamp), m=dining-table(diningTable), n=dining-chair-0(diningChair), o=dining-chair-1(diningChair), p=dining-chair-2(diningChair), q=dining-chair-3(diningChair), r=living-plant(plantPot), s=living-side-table(coffeeTable), t=living-drape(curtain), u=dining-vessel(vase), v=guest-dresser(dresser), w=closet-storage(wardrobe), x=deck-planter(lowPlanter)

### Hall (level main) — map x 10.97..14.36, z -1.57..1.25; column ticks at whole metres (last digit of x shown)
```
      1    2    3    4
      |    |    |    |
 -1.5  ##g   ##     ##e
 -1.3  ########DDDDD##e
 -1.1  ########DDDDD##
 -0.9  DD...........##b
 -0.7  DD...........##f
 -0.5  DD.aaaaaaaa..##f
 -0.3  DD.aaaaaaaa..##
 -0.1  DD.aaaaaaaa..DD
  0.1  DD...........DD
  0.3  DD...........DD
  0.5  DD...........DD
  0.7  ##DDDDD#########
  0.9  ##DDDDD#########
  1.1  ##        cccccc
  1.3  ##        cccccc
```
legend: a=hall-runner(rug), b=bath-mat(rug), c=guest-rug(rug), d=hall-art(art on wall), e=shower(shower), f=toilet(toilet), g=closet-storage(wardrobe)

### Bath (level main) — map x 13.56..15.99, z -2.35..1.25; column ticks at whole metres (last digit of x shown)
```
        4    5    6
        |    |    |
 -2.3     hhhih##
 -2.0  ##########
 -1.9  ##########
 -1.6  ##cccccc##
 -1.5  ##cccccc##
 -1.3 D##......##
 -1.1 D##......##
 -0.9  ##aaa...##
 -0.6  ##ddd...##
 -0.4  ##ddd...##
 -0.3  ##......##
 -0.0  DD....ee##
  0.1  DD....ee##
  0.4  DD....ee##
  0.6  DD....ee##
  0.8 ###########
  1.0 ###########
  1.1 bbbbb  fg##
```
legend: a=bath-mat(rug), b=guest-rug(rug), c=shower(shower), d=toilet(toilet), e=vanity(vanity), f=guest-nightstand(nightstand), g=guest-lamp(tableLamp), h=primary-dresser(dresser), i=primary-dresser-vase(plantPot)

### Bedroom (level main) — map x 10.97..15.99, z 0.45..3.47; column ticks at whole metres (last digit of x shown)
```
      1    2    3    4    5    6
      |    |    |    |    |    |
  0.5  DD           DD    bb##
  0.8  ##DDDDD################
  0.9  ##DDDDD################
  1.1  ##........aaaaaaa..de##
  1.4  ##........aaaaaaa....##
  1.6  ##.......ccccccccccc.##
  1.8  ##.......ccccccccccc.##
  1.9  ##.......ccccccccccc.##
  2.2  ##.......ccccccccccc.##
  2.4  ##f......ccccccccccc.##
  2.5  ##f......ccccccccccc.##
  2.8  ##f.......aaaaaaa....##
  3.0 ##########WWWWWWWWWW####
  3.2 ##########WWWWWWWWWW####
  3.4
  3.5
```
legend: a=guest-rug(rug), b=vanity(vanity), c=guest-bed(bed), d=guest-nightstand(nightstand), e=guest-lamp(tableLamp), f=guest-dresser(dresser), g=guest-drape(curtain)

### Primary Suite (level main) — map x 12.13..15.99, z -6.38..-0.77; column ticks at whole metres (last digit of x shown)
```
          3    4    5    6
          |    |    |    |
 -6.3
 -6.1  ####WWWWWWWWWW###
 -5.9  ####WWWWWWWWWW###
 -5.7  ##.h..eeeeeeeei##
 -5.5  ##.f..eeeeeeeeg##
 -5.3  DD....eeeeeeee.##
 -5.1  DDbbbbeeeeeeeeb##
 -4.9  DDbbbbeeeeeeeeb##
 -4.7  DDbbbbeeeeeeeeb##
 -4.5  DDbbbbeeeeeeeeb##
 -4.3  DDbbbbeeeeeeeeb##
 -4.1  DDbbbbeeeeeeeeb##
 -3.9  DDbbbbeeeeeeeeb##
 -3.7  DDbbbbeeeeeeeeb##
 -3.5  DDbbbbbbbbbbbbb##
 -3.3  ##bbbbbbbbbbbbb##
 -3.1 ###.............##
 -2.9 ###.............##
 -2.7  ##.............##
 -2.5  DD.............##
 -2.3  DD........jjjkj##
 -2.1  DD.....##########
 -1.9  DD.....##########
 -1.7  DD.....##cccccc##
 -1.5  ##.....##cccccc##
 -1.3 ###DDDDD##cccccc##
 -1.1 ###DDDDD##      ##
 -0.9         ##aaaa  ##
 -0.7         ##ddda  ##
```
legend: a=bath-mat(rug), b=primary-rug(rug), c=shower(shower), d=toilet(toilet), e=primary-bed(bed), f=primary-nightstand(nightstand), g=primary-nightstand-2(nightstand), h=primary-lamp(tableLamp), i=primary-lamp-2(tableLamp), j=primary-dresser(dresser), k=primary-dresser-vase(plantPot), l=primary-art(art on wall)

### Primary Closet (level main) — map x 10.97..12.93, z -3.40..-0.77; column ticks at whole metres (last digit of x shown)
```
      1    2
      |    |
 -3.3        ##a
 -3.1 #########
 -2.9 #########
 -2.7  ##c...##
 -2.5  ##c...DD
 -2.3  ##c...DD
 -2.1  ##c...DD
 -1.9  ##c...DD
 -1.7  ##c...DD
 -1.5  ##c...##
 -1.3  ########D
 -1.1  ########D
 -0.9  DD
 -0.7  DD
```
legend: a=primary-rug(rug), b=primary-drape(curtain), c=closet-storage(wardrobe)

## Furniture now (world footprint corners and height)
- shelves shelving at (0.31, -1.23) rot 90 p {"len":1.48,"d":0.34,"h":1.72,"contents":"bins"} → footprint (0.13, -0.48) (0.13, -1.97) (0.48, -1.97) (0.48, -0.48), height 1.72
- garage-bench bench at (0.68, -2.70) rot 0 p {"len":1.08,"d":0.36,"h":0.78,"utility":true} → footprint (0.13, -2.88) (1.22, -2.88) (1.22, -2.52) (0.13, -2.52), height 0.78
- kitchen-run kitchenRun at (3.91, 0.67) rot 90 p {"len":3.74,"sinkAt":-1.29,"rangeAt":0.09,"uppers":"shelves","hood":"plaster","backsplash":"limestone","veneer":true} → footprint (3.59, 2.54) (3.59, -1.20) (4.25, -1.20) (4.25, 2.54), height 2.30
- peninsula island at (5.79, 0.86) rot 90 p {"len":4.05,"depth":0.66,"seats":3,"fascia":"slab","dressed":true,"woodBase":true,"bowl":"#a65d3c","fruit":"lemon"} → footprint (5.45, 2.89) (5.45, -1.17) (6.12, -1.17) (6.12, 2.89), height 0.91
- stool-0 barStool at (6.34, -0.33) rot -90 p {"style":"cane","seat":"leather","dia":0.38,"procedural":true} → footprint (6.51, -0.52) (6.51, -0.14) (6.17, -0.14) (6.17, -0.52), height 0.84
- stool-1 barStool at (6.34, 0.38) rot -90 p {"style":"cane","seat":"leather","dia":0.38,"procedural":true} → footprint (6.51, 0.19) (6.51, 0.57) (6.17, 0.57) (6.17, 0.19), height 0.84
- stool-2 barStool at (6.34, 1.09) rot -90 p {"style":"cane","seat":"leather","dia":0.38,"procedural":true} → footprint (6.51, 0.90) (6.51, 1.28) (6.17, 1.28) (6.17, 0.90), height 0.84
- peninsula-pendant-1 pendant at (5.79, -0.30) rot 0 y ceiling p {"style":"bell","finish":"plaster","dia":0.4} → footprint (5.59, -0.50) (5.99, -0.50) (5.99, -0.10) (5.59, -0.10), height 1.13
- peninsula-pendant-2 pendant at (5.79, 0.86) rot 0 y ceiling p {"style":"bell","finish":"plaster","dia":0.4} → footprint (5.59, 0.66) (5.99, 0.66) (5.99, 1.06) (5.59, 1.06), height 1.13
- peninsula-pendant-3 pendant at (5.79, 2.02) rot 0 y ceiling p {"style":"bell","finish":"plaster","dia":0.4} → footprint (5.59, 1.82) (5.99, 1.82) (5.99, 2.22) (5.59, 2.22), height 1.13
- fireplace fireplace at (9.36, -2.63) rot 0 p {"len":1.66,"h":1.23,"enclosedBurner":true} → footprint (8.53, -2.81) (10.19, -2.81) (10.19, -2.23) (8.53, -2.23), height 1.23
- sofa sofa at (9.36, 1.43) rot 180 p {"style":"track","len":2.38,"seats":2,"arm":"slope","model":"sofa_linen","stageThrow":true,"tailored":true,"throwTone":"#874a2e"} → footprint (10.55, 1.92) (8.17, 1.92) (8.17, 0.93) (10.55, 0.93), height 0.81
- coffee coffeeTable at (9.36, 0.15) rot 180 p {"shape":"organic","material":"stone","procedural":true,"len":1.08,"wid":0.58,"staging":2} → footprint (9.88, 0.43) (8.81, 0.43) (8.81, -0.12) (9.88, -0.12), height 0.36
- lounge armchair at (8.40, -0.62) rot 45 p {"len":0.77,"depth":0.78,"style":"sling","procedural":true} → footprint (7.87, -0.61) (8.41, -1.15) (8.89, -0.66) (8.36, -0.13), height 0.75
- living-lamp floorLamp at (9.42, 2.53) rot 0 p {"h":1.48,"model":"floor_lamp_tripod"} → footprint (9.23, 2.34) (9.61, 2.34) (9.61, 2.72) (9.23, 2.72), height 1.48
- dining-table diningTable at (7.34, -1.87) rot 0 p {"len":1.34,"wid":0.75,"legs":"trestle","model":"dining_table_trestle","curated":true} → footprint (6.66, -2.25) (8.01, -2.25) (8.01, -1.50) (6.66, -1.50), height 0.75
- dining-chair-0 diningChair at (8.12, -1.87) rot -90 p {"style":"cane","fabric":"accent","procedural":true} → footprint (8.40, -2.10) (8.40, -1.65) (7.91, -1.65) (7.91, -2.10), height 0.78
- dining-chair-1 diningChair at (6.56, -1.87) rot 90 p {"style":"cane","fabric":"accent","procedural":true} → footprint (6.27, -1.65) (6.27, -2.10) (6.76, -2.10) (6.76, -1.65), height 0.78
- dining-chair-2 diningChair at (7.34, -2.36) rot 0 p {"style":"cane","fabric":"accent","procedural":true} → footprint (7.11, -2.64) (7.56, -2.64) (7.56, -2.15) (7.11, -2.15), height 0.78
- dining-chair-3 diningChair at (7.34, -1.39) rot 180 p {"style":"cane","fabric":"accent","procedural":true} → footprint (7.56, -1.11) (7.11, -1.11) (7.11, -1.60) (7.56, -1.60), height 0.78
- dining-pendant pendant at (7.34, -1.87) rot 0 y ceiling p {"style":"bell","finish":"plaster","dia":0.4,"table":"dining-table"} → footprint (7.13, -2.08) (7.54, -2.08) (7.54, -1.67) (7.13, -1.67), height 1.13
- living-rug rug at (9.27, 0.15) rot 0 p {"pattern":"vintage","field":"#c3a379","woven":true,"len":3.05,"wid":2.44} → footprint (7.75, -1.07) (10.79, -1.07) (10.79, 1.37) (7.75, 1.37), height 0.01
- living-art art at (9.36, -2.86) rot 0 y 1.85 p {"print":65937,"frame":"oak","w":1.2,"h":0.93} → footprint (8.78, -2.87) (9.94, -2.87) (9.94, -2.84) (8.78, -2.84), height 0.93
- dining-art art at (6.17, -2.86) rot 0 y 1.81 p {"print":"gen:california-gesture","frame":"oak","w":1,"h":0.73} → footprint (5.69, -2.87) (6.65, -2.87) (6.65, -2.84) (5.69, -2.84), height 0.73
- living-plant plantPot at (7.79, 2.54) rot 0 p {"h":2.06,"seed":173,"procedural":true,"species":"olive","leaves":420,"crownWidth":0.85,"leafTone":"#768858","potTone":"#9b5638"} → footprint (7.35, 2.19) (8.11, 2.19) (8.11, 2.91) (7.35, 2.91), height 1.77
- living-side-table coffeeTable at (7.75, 1.55) rot 0 p {"shape":"round","material":"wood","len":0.36,"wid":0.36,"h":0.49,"procedural":true,"undressed":true} → footprint (7.57, 1.37) (7.93, 1.37) (7.93, 1.73) (7.57, 1.73), height 0.49
- living-drape curtain at (8.02, 2.86) rot 180 p {"w":2.9,"h":3.15,"open":0.78,"maxCols":40,"sewn":true} → footprint (9.57, 2.95) (6.47, 2.95) (6.47, 2.79) (9.57, 2.79), height 3.18
- kitchen-shade curtain at (4.56, 2.86) rot 180 p {"w":1.04,"h":2.3,"kind":"shade","shadeH":0.38,"maxCols":40,"sewn":true} → footprint (5.08, 2.86) (4.04, 2.86) (4.04, 2.81) (5.08, 2.81), height 0.39
- dining-vessel vase at (7.34, -1.87) rot 0 y 1.20 p {"h":0.24,"branches":3,"tone":"#b66f53","procedural":true} → footprint (7.22, -2.00) (7.47, -2.00) (7.47, -1.81) (7.22, -1.81), height 0.43
- hall-art art at (12.07, -1.07) rot 0 y 1.63 p {"print":"gen:california-bands","frame":"oak","w":0.52,"h":0.64} → footprint (11.81, -1.07) (12.33, -1.07) (12.33, -1.05) (11.81, -1.05), height 0.62
- hall-runner rug at (12.59, -0.25) rot 0 p {"pattern":"vintage","field":"#c3a379","woven":true,"len":1.72,"wid":0.66} → footprint (11.73, -0.58) (13.45, -0.58) (13.45, 0.08) (11.73, 0.08), height 0.01
- shower shower at (14.73, -1.57) rot 0 p {"w":1.19,"d":0.6,"wallFlange":0.027,"riser":0.19,"stool":false,"fixture":"brass"} → footprint (14.13, -1.87) (15.33, -1.87) (15.33, -1.26) (14.13, -1.26), height 2.33
- toilet toilet at (14.44, -0.63) rot 90 p {} → footprint (14.09, -0.44) (14.09, -0.82) (14.75, -0.82) (14.75, -0.44), height 0.75
- vanity vanity at (15.22, 0.29) rot -90 p {"style":"oak","mirrorShape":"arch","fixture":"brass","len":0.62,"depth":0.37,"sinks":1,"upstand":"stone","listing":true} → footprint (15.42, -0.09) (15.42, 0.67) (15.03, 0.67) (15.03, -0.09), height 1.63
- bath-towel-rail towelRail at (15.42, -0.64) rot -90 y 1.55 p {"tone":"#6f7650","finish":"brass"} → footprint (15.42, -0.86) (15.42, -0.42) (15.32, -0.42) (15.32, -0.86), height 0.34
- bath-art art at (15.42, -0.67) rot -90 y 1.72 p {"print":"gen:california-bands","frame":"oak","w":0.35,"h":0.42} → footprint (15.42, -0.84) (15.42, -0.50) (15.40, -0.50) (15.40, -0.84), height 0.40
- bath-mat rug at (14.53, -0.81) rot 0 p {"kind":"mat","len":0.6,"wid":0.4} → footprint (14.23, -1.01) (14.83, -1.01) (14.83, -0.61) (14.23, -0.61), height 0.01
- guest-bed bed at (13.99, 1.99) rot -90 p {"size":"twin","style":"cane","headH":0.95,"procedural":true,"dressing":"hotel","duvet":"#e6d9c1","throwColor":"#874a2e","lumbar":"#6f7650","compactBedding":true,"throwDepth":0.34} → footprint (15.08, 1.40) (15.08, 2.58) (12.97, 2.58) (12.97, 1.40), height 0.96
- guest-nightstand nightstand at (15.24, 1.15) rot -90 p {"procedural":true,"style":"cane","w":0.32} → footprint (15.44, 0.99) (15.44, 1.31) (15.01, 1.31) (15.01, 0.99), height 0.52
- guest-lamp tableLamp at (15.24, 1.15) rot 0 y 0.97 p {"h":0.48,"style":"terracotta","procedural":true} → footprint (15.12, 1.03) (15.35, 1.03) (15.35, 1.27) (15.12, 1.27), height 0.48
- guest-dresser dresser at (11.63, 2.55) rot 90 p {"procedural":false,"len":0.78,"d":0.32} → footprint (11.47, 2.93) (11.47, 2.16) (11.79, 2.16) (11.79, 2.93), height 0.78
- guest-rug rug at (13.85, 1.99) rot -90 p {"pattern":"vintage","field":"#c3a379","woven":true,"len":1.95,"wid":1.55} → footprint (14.62, 1.01) (14.62, 2.97) (13.07, 2.97) (13.07, 1.01), height 0.01
- guest-drape curtain at (14.05, 2.86) rot 180 p {"w":2.4,"h":2.45,"open":0.78,"maxCols":40,"sewn":true} → footprint (15.35, 2.95) (12.75, 2.95) (12.75, 2.79) (15.35, 2.79), height 2.48
- guest-ceiling pendant at (13.65, 2.02) rot 0 y ceiling p {"style":"drum","dia":0.4,"drop":0.22} → footprint (13.45, 1.82) (13.85, 1.82) (13.85, 2.22) (13.45, 2.22), height 0.38
- guest-art art at (15.44, 1.99) rot -90 y 1.81 p {"print":64818,"frame":"oak","w":0.82,"h":0.6} → footprint (15.44, 1.58) (15.44, 2.40) (15.41, 2.40) (15.41, 1.58), height 0.53
- primary-bed bed at (14.34, -4.69) rot 0 p {"style":"cane","headH":0.748,"procedural":true,"dressing":"hotel","duvet":"#e6d9c1","throwColor":"#874a2e","lumbar":"#6f7650","size":"full","platform":0.224,"lowProfile":true} → footprint (13.56, -5.78) (15.12, -5.78) (15.12, -3.67) (13.56, -3.67), height 0.76
- primary-nightstand nightstand at (13.04, -5.65) rot 0 p {"procedural":true,"style":"cane","w":0.35,"d":0.34,"h":0.52} → footprint (12.87, -5.82) (13.21, -5.82) (13.21, -5.45) (12.87, -5.45), height 0.52
- primary-nightstand-2 nightstand at (15.27, -5.65) rot 0 p {"procedural":true,"style":"cane","w":0.3,"d":0.34,"h":0.52} → footprint (15.12, -5.82) (15.42, -5.82) (15.42, -5.45) (15.12, -5.45), height 0.52
- primary-lamp tableLamp at (13.04, -5.65) rot 0 y 0.97 p {"h":0.48,"style":"terracotta","procedural":true} → footprint (12.92, -5.77) (13.16, -5.77) (13.16, -5.53) (12.92, -5.53), height 0.48
- primary-lamp-2 tableLamp at (15.27, -5.65) rot 0 y 0.97 p {"h":0.48,"style":"terracotta","procedural":true} → footprint (15.15, -5.77) (15.39, -5.77) (15.39, -5.53) (15.15, -5.53), height 0.48
- primary-dresser dresser at (14.88, -2.23) rot 180 p {"procedural":false,"len":1.06,"d":0.36} → footprint (15.41, -2.05) (14.35, -2.05) (14.35, -2.41) (15.41, -2.41), height 0.78
- primary-rug rug at (14.10, -4.18) rot 0 p {"pattern":"vintage","field":"#c3a379","woven":true,"len":2.6,"wid":2} → footprint (12.80, -5.18) (15.40, -5.18) (15.40, -3.18) (12.80, -3.18), height 0.01
- primary-dresser-vase plantPot at (15.09, -2.23) rot 0 y 1.23 p {"h":0.64,"species":"fiddle","leaves":30,"potTone":"#ad7050","procedural":true} → footprint (14.94, -2.39) (15.19, -2.39) (15.19, -2.09) (14.94, -2.09), height 0.57
- primary-art art at (15.44, -4.30) rot -90 y 1.62 p {"print":65925,"frame":"oak","w":1.25,"h":0.68} → footprint (15.44, -4.71) (15.44, -3.89) (15.41, -3.89) (15.41, -4.71), height 0.68
- primary-shade curtain at (14.10, -5.76) rot 0 p {"w":2,"h":2.25,"kind":"shade","shadeH":0.43,"maxCols":40,"sewn":true} → footprint (13.10, -5.76) (15.10, -5.76) (15.10, -5.71) (13.10, -5.71), height 0.44
- primary-drape curtain at (12.75, -4.42) rot 90 p {"w":2.35,"h":2.33,"open":0.78,"maxCols":40,"sewn":true} → footprint (12.66, -3.15) (12.66, -5.69) (12.82, -5.69) (12.82, -3.15), height 2.36
- primary-ceiling pendant at (14.02, -4.30) rot 0 y ceiling p {"style":"drum","dia":0.4,"drop":0.22} → footprint (13.82, -4.50) (14.22, -4.50) (14.22, -4.10) (13.82, -4.10), height 0.38
- closet-storage wardrobe at (11.63, -2.07) rot 90 p {"open":true,"len":1.55,"d":0.33,"h":2.3,"garmentMain":"#efe9de","garmentLinen":"#e6dccb","garmentAccent":"#6f7650"} → footprint (11.46, -1.30) (11.46, -2.84) (11.80, -2.84) (11.80, -1.30), height 2.30
- deck-sofa outdoorSofa at (8.27, -6.03) rot 0 p {"len":2.02,"depth":0.77} → footprint (7.26, -6.41) (9.28, -6.41) (9.28, -5.65) (7.26, -5.65), height 0.88
- deck-chair outdoorChair at (7.03, -4.72) rot 110 p {} → footprint (6.77, -4.17) (6.48, -4.98) (7.29, -5.27) (7.58, -4.46), height 0.88
- deck-coffee outdoorCoffeeTable at (8.26, -4.92) rot 0 p {"w":0.93,"d":0.52} → footprint (7.82, -5.16) (8.70, -5.16) (8.70, -4.68) (7.82, -4.68), height 0.72
- deck-chair-east outdoorChair at (9.82, -5.36) rot -90 p {"len":0.71,"depth":0.73} → footprint (10.19, -5.71) (10.19, -5.01) (9.45, -5.01) (9.45, -5.71), height 0.88
- garden-table outdoorCoffeeTable at (3.96, -6.11) rot 0 p {"w":0.57,"d":0.56} → footprint (3.69, -6.37) (4.23, -6.37) (4.23, -5.85) (3.69, -5.85), height 0.72
- deck-lantern plantPot at (6.36, -6.06) rot 0 p {"h":0.68,"species":"olive","leaves":46,"seed":4,"potTone":"#ad7861","procedural":true} → footprint (6.18, -6.23) (6.51, -6.23) (6.51, -5.92) (6.18, -5.92), height 0.58
- deck-planter lowPlanter at (10.69, -3.47) rot 0 → footprint (10.39, -3.77) (10.99, -3.77) (10.99, -3.17) (10.39, -3.17), height 0.57
- entry-urn planterUrn at (11.87, 4.19) rot 0 p {"h":0.67,"seed":12} → footprint (11.35, 3.64) (12.50, 3.64) (12.50, 4.81) (11.35, 4.81), height 1.64
- garden-bench outdoorSofa at (4.83, -6.08) rot 90 p {"len":1.48,"depth":0.68} → footprint (4.49, -5.34) (4.49, -6.82) (5.17, -6.82) (5.17, -5.34), height 0.88
- heat-pump model:aircon at (-0.98, -1.84) rot 90 p {} → footprint (-1.20, -0.96) (-1.20, -2.75) (-0.82, -2.75) (-0.82, -0.96), height 0.92

## Lint violations now (0)
