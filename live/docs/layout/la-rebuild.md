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
 -3.3                                      vvv
 -3.1 ############################################
 -2.9 ############################################
 -2.7  ##........................hhhhhhhhh...rr#uu
 -2.5  ##.................pp.....hhhhhhhhh...rr#
 -2.3  DD.................pp.....hhhhhhhhh.....#
 -2.1  DD...............mmmmmmm................#
 -1.9  DD.............ooommsmmnnn..............#
 -1.7  DD.............ooommmmmnnn..............#
 -1.5  DD.................qq...................#
 -1.3  ##.................qq...kk..............###
 -1.1  ##ccc......ddd.........kkkk.............###
 -0.9  ##ccc......ddd.........kkkkk............D
 -0.7  ##ccc......ddd..........kkk.............D
 -0.5  ##ccc......dddee........akaaaaaaaaaaa...D b
 -0.3  ##ccc......dddee........aaaaaaaaaaaaa...D b
 -0.1  ##ccc......ddd..........aaaajjjjjaaaa...D b
  0.1  ##ccc......ddd..........aaaajjjjjaaaa...D
  0.3  ##ccc......dddff........aaaajjjjjaaaa...D
  0.5  ##ccc......dddff........aaaaaaaaaaaaa...D
  0.7  ##ccc......ddd........llaaaaaaaaaaaaa...D
  0.9  ##ccc......ddd........llaaaaaaaaaaaaa...##D
  1.1  ##ccc......dddgg........aiiiiiiiiiiia...#
  1.3  ##ccc......ddd...........iiiiiiiiiii....#
  1.5  ##ccc......ddd...........iiiiiiiiiii....#
  1.7  ##ccc......ddd...........iiiiiiiiiii....#
  1.9  ##ccc......ddd...........iiiiiiiiiii....#
  2.1  ##ccc......ddd..........................#
  2.3  ##ccc......ddd..........................#tt
  2.5  ##ccc......ddd..........................#tt
  2.7  ##.........ddd..........................#tt
  2.9  ####WWWWW##########WWWWWWWWWW#####DDDDD####
  3.1  ####WWWWW##########WWWWWWWWWW#####DDDDD####
  3.3 D##
  3.5  ##
```
legend: a=living-rug(rug), b=hall-runner(rug), c=kitchen-run(kitchenRun), d=peninsula(island), e=stool-0(barStool), f=stool-1(barStool), g=stool-2(barStool), h=fireplace(fireplace), i=sofa(sofa), j=coffee(coffeeTable), k=lounge(armchair), l=living-lamp(floorLamp), m=dining-table(diningTable), n=dining-chair-0(diningChair), o=dining-chair-1(diningChair), p=dining-chair-2(diningChair), q=dining-chair-3(diningChair), r=living-plant(plantPot), s=dining-vessel(vase), t=guest-dresser(dresser), u=closet-storage(wardrobe), v=deck-planter(lowPlanter)

### Hall (level main) — map x 10.97..14.36, z -1.57..1.25; column ticks at whole metres (last digit of x shown)
```
      1    2    3    4
      |    |    |    |
 -1.5  ##    ##     ##e
 -1.3  ########DDDDD##e
 -1.1  ########DDDDD##
 -0.9  DD...........##b
 -0.7  DD...........##b
 -0.5  DD.aaaaaaaa..##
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
legend: a=hall-runner(rug), b=bath-mat(rug), c=guest-rug(rug), d=hall-art(art on wall), e=shower(shower)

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
 -0.6  ##aaaddd##
 -0.4  ##...ddd##
 -0.3  ##......##
 -0.0  DD......##
  0.1  DD....ee##
  0.4  DD....ee##
  0.6  DD....ee##
  0.8 ###########
  1.0 ###########
  1.1 bbbbb  fg##
```
legend: a=bath-mat(rug), b=guest-rug(rug), c=shower(shower), d=toilet(toilet), e=vanity(vanity), f=guest-nightstand(nightstand), g=guest-lamp(tableLamp), h=primary-dresser(dresser), i=primary-dresser-vase(vase)

### Bedroom (level main) — map x 10.97..15.99, z 0.45..3.47; column ticks at whole metres (last digit of x shown)
```
      1    2    3    4    5    6
      |    |    |    |    |    |
  0.5  DD           DD    bb##
  0.8  ##DDDDD################
  0.9  ##DDDDD################
  1.1  ##........aaaaaaa..de##
  1.4  ##........aaaaaaa....##
  1.6  ##.......cccccccccccc##
  1.8  ##.......cccccccccccc##
  1.9  ##.......cccccccccccc##
  2.2  ##.......cccccccccccc##
  2.4  ##f......cccccccccccc##
  2.5  ##f......cccccccccccc##
  2.8  ##f.......aaaaaaa....##
  3.0 ##########WWWWWWWWWW####
  3.2 ##########WWWWWWWWWW####
  3.4
  3.5
```
legend: a=guest-rug(rug), b=vanity(vanity), c=guest-bed(bed), d=guest-nightstand(nightstand), e=guest-lamp(tableLamp), f=guest-dresser(dresser)

### Primary Suite (level main) — map x 12.13..15.99, z -6.38..-0.77; column ticks at whole metres (last digit of x shown)
```
          3    4    5    6
          |    |    |    |
 -6.3
 -6.1  ####WWWWWWWWWW###
 -5.9  ####WWWWWWWWWW###
 -5.7  ##....gfeeeeeee##
 -5.5  ##......eeeeeee##
 -5.3  DD......eeeeeee##
 -5.1  DD..bbbbeeeeeee##
 -4.9  DD..bbbbeeeeeee##
 -4.7  DD..bbbbeeeeeee##
 -4.5  DD..bbbbeeeeeee##
 -4.3  DD..bbbbeeeeeee##
 -4.1  DD..bbbbeeeeeee##
 -3.9  DD..bbbbeeeeeee##
 -3.7  DD..bbbbbbbbbbb##
 -3.5  DD..bbbbbbbbbbb##
 -3.3  ##..bbbbbbbbbbb##
 -3.1 ###.............##
 -2.9 ###.............##
 -2.7 k##.............##
 -2.5  DD.............##
 -2.3  DD........hhhih##
 -2.1  DD.....##########
 -1.9  DD.....##########
 -1.7  DD.....##cccccc##
 -1.5  ##.....##cccccc##
 -1.3 ###DDDDD##cccccc##
 -1.1 ###DDDDD##      ##
 -0.9         ##aaaa  ##
 -0.7         ##aaaddd##
```
legend: a=bath-mat(rug), b=primary-rug(rug), c=shower(shower), d=toilet(toilet), e=primary-bed(bed), f=primary-nightstand(nightstand), g=primary-lamp(tableLamp), h=primary-dresser(dresser), i=primary-dresser-vase(vase), j=primary-art(art on wall), k=closet-storage(wardrobe)

### Primary Closet (level main) — map x 10.97..12.93, z -3.40..-0.77; column ticks at whole metres (last digit of x shown)
```
      1    2
      |    |
 -3.3        ##
 -3.1 #########
 -2.9 #########
 -2.7 a##bbbb##
 -2.5 a##....DD
 -2.3  ##....DD
 -2.1  ##....DD
 -1.9  ##....DD
 -1.7  ##....DD
 -1.5  ##....##
 -1.3  ########D
 -1.1  ########D
 -0.9  DD
 -0.7  DD
```
legend: a=living-plant(plantPot), b=closet-storage(wardrobe)

## Furniture now (world footprint corners and height)
- shelves shelving at (0.31, -1.23) rot 90 p {"woodFinish":"light-oak","procedural":false,"len":1.48,"d":0.34,"h":1.72} → footprint (0.13, -0.48) (0.13, -1.97) (0.48, -1.97) (0.48, -0.48), height 1.96
- garage-bench bench at (0.68, -2.70) rot 0 p {"len":1.08,"d":0.36} → footprint (0.15, -2.87) (1.20, -2.87) (1.20, -2.53) (0.15, -2.53), height 0.45
- kitchen-run kitchenRun at (3.91, 0.67) rot 90 p {"len":3.74,"sinkAt":-1.29,"rangeAt":0.09,"uppers":"shelves"} → footprint (3.59, 2.54) (3.59, -1.20) (4.25, -1.20) (4.25, 2.54), height 2.30
- peninsula island at (5.79, 0.86) rot 90 p {"len":4.05,"depth":0.66,"seats":3} → footprint (5.45, 2.89) (5.45, -1.17) (6.12, -1.17) (6.12, 2.89), height 0.91
- stool-0 barStool at (6.34, -0.33) rot -90 p {"dia":0.36} → footprint (6.52, -0.51) (6.52, -0.15) (6.16, -0.15) (6.16, -0.51), height 0.65
- stool-1 barStool at (6.34, 0.38) rot -90 p {"dia":0.36} → footprint (6.52, 0.20) (6.52, 0.56) (6.16, 0.56) (6.16, 0.20), height 0.65
- stool-2 barStool at (6.34, 1.09) rot -90 p {"dia":0.36} → footprint (6.52, 0.91) (6.52, 1.27) (6.16, 1.27) (6.16, 0.91), height 0.65
- peninsula-pendant-1 pendant at (5.79, -0.18) rot 0 y ceiling p {"style":"cone","dia":0.33} → footprint (5.62, -0.35) (5.96, -0.35) (5.96, -0.01) (5.62, -0.01), height 1.10
- peninsula-pendant-2 pendant at (5.79, 1.45) rot 0 y ceiling p {"style":"cone","dia":0.33} → footprint (5.62, 1.28) (5.96, 1.28) (5.96, 1.62) (5.62, 1.62), height 1.10
- fireplace fireplace at (9.36, -2.63) rot 0 p {"len":1.66,"h":1.07} → footprint (8.53, -2.81) (10.19, -2.81) (10.19, -2.23) (8.53, -2.23), height 1.07
- sofa sofa at (9.36, 1.43) rot 180 p {"style":"track","len":2.38,"seats":2,"arm":"slope"} → footprint (10.55, 1.92) (8.17, 1.92) (8.17, 0.94) (10.55, 0.94), height 0.84
- coffee coffeeTable at (9.36, 0.15) rot 180 p {"shape":"oval","material":"stone","len":1.08,"wid":0.58,"staging":2} → footprint (9.90, 0.44) (8.82, 0.44) (8.82, -0.14) (9.90, -0.14), height 0.36
- lounge armchair at (8.27, -0.94) rot 45 p {"len":0.72,"depth":0.76} → footprint (7.71, -0.99) (8.22, -1.50) (8.79, -0.93) (8.28, -0.42), height 0.84
- living-lamp floorLamp at (7.84, 0.88) rot 0 p {"boundShade":true,"h":1.48} → footprint (7.64, 0.68) (8.03, 0.68) (8.03, 1.07) (7.64, 1.07), height 1.48
- dining-table diningTable at (7.34, -1.87) rot 0 p {"len":1.34,"wid":0.75,"legs":"trestle","procedural":true} → footprint (6.66, -2.25) (8.01, -2.25) (8.01, -1.50) (6.66, -1.50), height 0.75
- dining-chair-0 diningChair at (8.12, -1.87) rot -90 p {"style":"rail","fabric":"main","procedural":true} → footprint (8.40, -2.10) (8.40, -1.65) (7.91, -1.65) (7.91, -2.10), height 0.78
- dining-chair-1 diningChair at (6.56, -1.87) rot 90 p {"style":"rail","fabric":"main","procedural":true} → footprint (6.27, -1.65) (6.27, -2.10) (6.76, -2.10) (6.76, -1.65), height 0.78
- dining-chair-2 diningChair at (7.34, -2.36) rot 0 p {"style":"rail","fabric":"main","procedural":true} → footprint (7.11, -2.64) (7.56, -2.64) (7.56, -2.15) (7.11, -2.15), height 0.78
- dining-chair-3 diningChair at (7.34, -1.39) rot 180 p {"style":"rail","fabric":"main","procedural":true} → footprint (7.56, -1.11) (7.11, -1.11) (7.11, -1.60) (7.56, -1.60), height 0.78
- dining-pendant pendant at (7.34, -1.87) rot 0 y ceiling p {"style":"cone","dia":0.38,"table":"dining-table"} → footprint (7.15, -2.06) (7.52, -2.06) (7.52, -1.69) (7.15, -1.69), height 1.12
- living-rug rug at (9.36, 0.28) rot 180 p {"pattern":"border","len":2.8,"wid":1.9} → footprint (10.76, 1.23) (7.96, 1.23) (7.96, -0.67) (10.76, -0.67), height 0.01
- living-art art at (7.43, -2.86) rot 0 y 1.49 p {"print":65925,"frame":"oak","w":1.55,"h":0.93} → footprint (6.87, -2.87) (7.99, -2.87) (7.99, -2.84) (6.87, -2.84), height 0.93
- living-plant plantPot at (10.99, -2.66) rot 0 p {"h":1.23,"seed":65925,"procedural":true} → footprint (10.77, -2.87) (11.26, -2.87) (11.26, -2.42) (10.77, -2.42), height 1.07
- dining-vessel vase at (7.34, -1.87) rot 0 y 1.20 p {"h":0.19,"branches":3} → footprint (7.23, -1.98) (7.44, -1.98) (7.44, -1.81) (7.23, -1.81), height 0.34
- hall-art art at (12.07, -1.07) rot 0 y 1.63 p {"print":64729,"frame":"oak","w":0.52,"h":0.64} → footprint (11.81, -1.07) (12.32, -1.07) (12.32, -1.05) (11.81, -1.05), height 0.64
- hall-runner rug at (12.59, -0.25) rot 0 p {"pattern":"border","len":1.72,"wid":0.66} → footprint (11.73, -0.58) (13.45, -0.58) (13.45, 0.08) (11.73, 0.08), height 0.01
- shower shower at (14.73, -1.57) rot 0 p {"w":1.19,"d":0.6} → footprint (14.13, -1.87) (15.33, -1.87) (15.33, -1.26) (14.13, -1.26), height 2.13
- toilet toilet at (15.08, -0.53) rot -90 p {} → footprint (15.43, -0.72) (15.43, -0.34) (14.77, -0.34) (14.77, -0.72), height 0.75
- vanity vanity at (15.22, 0.36) rot -90 p {"len":0.6,"depth":0.37,"sinks":1} → footprint (15.42, -0.01) (15.42, 0.73) (15.03, 0.73) (15.03, -0.01), height 1.64
- bath-mat rug at (14.53, -0.81) rot 0 p {"pattern":"border","len":0.6,"wid":0.4} → footprint (14.23, -1.01) (14.83, -1.01) (14.83, -0.61) (14.23, -0.61), height 0.01
- guest-bed bed at (13.99, 1.99) rot -90 p {"size":"twin","style":"upholstered","channels":3,"headH":0.91} → footprint (15.44, 1.42) (15.44, 2.56) (12.97, 2.56) (12.97, 1.42), height 1.16
- guest-nightstand nightstand at (15.24, 1.15) rot -90 p {"woodFinish":"light-oak","procedural":false,"w":0.32} → footprint (15.44, 0.99) (15.44, 1.31) (15.03, 1.31) (15.03, 0.99), height 0.52
- guest-lamp tableLamp at (15.24, 1.15) rot 0 y 0.97 p {"h":0.5} → footprint (15.13, 1.05) (15.34, 1.05) (15.34, 1.25) (15.13, 1.25), height 0.50
- guest-dresser dresser at (11.63, 2.55) rot 90 p {"woodFinish":"light-oak","procedural":false,"len":0.78,"d":0.32} → footprint (11.47, 2.93) (11.47, 2.16) (11.79, 2.16) (11.79, 2.93), height 0.78
- guest-rug rug at (13.85, 1.99) rot -90 p {"pattern":"border","len":1.95,"wid":1.55} → footprint (14.62, 1.01) (14.62, 2.97) (13.07, 2.97) (13.07, 1.01), height 0.01
- guest-art art at (15.44, 1.99) rot -90 y 1.81 p {"print":64818,"frame":"oak","w":0.82,"h":0.6} → footprint (15.44, 1.58) (15.44, 2.40) (15.41, 2.40) (15.41, 1.58), height 0.53
- primary-bed bed at (14.67, -4.73) rot 0 p {"style":"wood","headH":0.71,"size":"full","procedural":true,"platform":0.22,"lowProfile":true} → footprint (13.90, -5.84) (15.43, -5.84) (15.43, -3.71) (13.90, -3.71), height 0.71
- primary-nightstand nightstand at (13.66, -5.69) rot 0 p {"woodFinish":"light-oak","procedural":false,"w":0.34,"d":0.29,"h":0.49} → footprint (13.49, -5.83) (13.83, -5.83) (13.83, -5.55) (13.49, -5.55), height 0.49
- primary-lamp tableLamp at (13.66, -5.69) rot 0 y 0.94 p {"h":0.5} → footprint (13.56, -5.79) (13.76, -5.79) (13.76, -5.59) (13.56, -5.59), height 0.50
- primary-dresser dresser at (14.88, -2.23) rot 180 p {"woodFinish":"light-oak","procedural":false,"len":1.06,"d":0.36} → footprint (15.41, -2.05) (14.35, -2.05) (14.35, -2.41) (15.41, -2.41), height 0.78
- primary-rug rug at (14.32, -4.18) rot 0 p {"pattern":"border","len":2.25,"wid":1.9} → footprint (13.19, -5.13) (15.44, -5.13) (15.44, -3.23) (13.19, -3.23), height 0.01
- primary-dresser-vase vase at (15.09, -2.23) rot 0 y 1.23 p {"h":0.19,"branches":3} → footprint (14.99, -2.34) (15.20, -2.34) (15.20, -2.17) (14.99, -2.17), height 0.34
- primary-art art at (15.44, -3.94) rot -90 y 1.57 p {"print":65937,"frame":"oak","w":1.38,"h":0.77} → footprint (15.44, -4.42) (15.44, -3.46) (15.41, -3.46) (15.41, -4.42), height 0.77
- closet-storage wardrobe at (11.95, -2.74) rot 0 p {"len":0.91,"d":0.245,"h":2.08} → footprint (11.49, -2.86) (12.41, -2.86) (12.41, -2.61) (11.49, -2.61), height 2.08
- deck-sofa outdoorSofa at (8.27, -6.03) rot 0 p {"len":2.02,"depth":0.77} → footprint (7.26, -6.41) (9.28, -6.41) (9.28, -5.65) (7.26, -5.65), height 0.88
- deck-chair outdoorChair at (7.03, -4.72) rot 110 p {} → footprint (6.77, -4.17) (6.48, -4.98) (7.29, -5.27) (7.58, -4.46), height 0.88
- deck-coffee outdoorCoffeeTable at (8.26, -4.92) rot 0 p {"w":0.93,"d":0.52} → footprint (7.82, -5.16) (8.70, -5.16) (8.70, -4.68) (7.82, -4.68), height 0.72
- deck-chair-east outdoorChair at (9.82, -5.36) rot -90 p {"len":0.71,"depth":0.73} → footprint (10.19, -5.71) (10.19, -5.01) (9.45, -5.01) (9.45, -5.71), height 0.88
- garden-table outdoorCoffeeTable at (3.96, -6.11) rot 0 p {"w":0.57,"d":0.56} → footprint (3.69, -6.37) (4.23, -6.37) (4.23, -5.85) (3.69, -5.85), height 0.72
- deck-lantern planterUrn at (6.36, -6.06) rot 0 p {"h":0.54,"seed":4} → footprint (5.75, -6.67) (7.00, -6.67) (7.00, -5.43) (5.75, -5.43), height 1.50
- deck-planter lowPlanter at (10.69, -3.47) rot 0 → footprint (10.39, -3.77) (10.99, -3.77) (10.99, -3.17) (10.39, -3.17), height 0.57
- entry-urn planterUrn at (11.87, 4.19) rot 0 p {"h":0.67,"seed":12} → footprint (11.35, 3.64) (12.50, 3.64) (12.50, 4.81) (11.35, 4.81), height 1.64
- garden-bench outdoorSofa at (4.83, -6.08) rot 90 p {"len":1.48,"depth":0.68} → footprint (4.49, -5.34) (4.49, -6.82) (5.17, -6.82) (5.17, -5.34), height 0.88
- heat-pump model:aircon at (-0.98, -1.84) rot 90 p {} → footprint (-1.20, -0.96) (-1.20, -2.75) (-0.82, -2.75) (-0.82, -0.96), height 0.92

## Lint violations now (0)
