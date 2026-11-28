# Layout brief: Palisades 1118 (desert-1118)

World plan coordinates in metres (x → east/right, z → south/front). Heights are absolute unless stated.

## Level 'main' (Main level), floor at y = 0.45, flat ceiling 2.75 m above the floor

### Rooms
- great "Great Room" (living, vaulted): x -6.25..-1.00, z -5.25..4.20; polygon (-6.25, 4.20) (-1.00, 4.20) (-1.00, 0.60) (-1.00, -1.40) (-1.00, -5.25) (-6.25, -5.25)
- entry "Entry" (entry): x -1.00..0.60, z 0.60..4.20; polygon (-1.00, 4.20) (0.60, 4.20) (0.60, 0.60) (-1.00, 0.60)
- bath2 "Bath" (bath): x 0.60..2.20, z 0.60..4.20; polygon (0.60, 4.20) (2.20, 4.20) (2.20, 0.60) (0.60, 0.60)
- bed3 "Bedroom 3" (bed): x 2.20..6.25, z 0.60..4.20; polygon (2.20, 4.20) (6.25, 4.20) (6.25, 0.60) (2.20, 0.60)
- hall "Hall" (hall): x -1.00..3.60, z -1.40..0.60; polygon (-1.00, 0.60) (3.60, 0.60) (3.60, -1.40) (-1.00, -1.40)
- ensuite "Primary Bath" (bath): x 3.60..6.25, z -1.40..0.60; polygon (3.60, 0.60) (6.25, 0.60) (6.25, -1.40) (3.60, -1.40)
- bed2 "Bedroom 2" (bed): x -1.00..2.40, z -5.25..-1.40; polygon (-1.00, -1.40) (2.40, -1.40) (2.40, -5.25) (-1.00, -5.25)
- primary "Primary Suite" (bed): x 2.40..6.25, z -5.25..-1.40; polygon (2.40, -1.40) (6.25, -1.40) (6.25, -5.25) (2.40, -5.25)

### Walls (centre lines; faces are ± thickness/2) and openings
- w-front-great: sw (-6.25, 4.20) → f_div (-1.00, 4.20), length 5.25, thickness 0.32, exterior
  - window gw-front: centre (-2.30, 4.20), spans (-3.05, 4.20)–(-1.55, 4.20), sill 0.60, head 2.50 above floor
- w-front-entry: f_div (-1.00, 4.20) → f_e (0.60, 4.20), length 1.60, thickness 0.32, exterior
  - door d-front: centre (-0.20, 4.20), spans (-0.70, 4.20)–(0.30, 4.20), sill 0.00, head 2.10 above floor
- w-front-bath: f_e (0.60, 4.20) → f_b (2.20, 4.20), length 1.60, thickness 0.32, exterior
  - window b2-front: centre (1.40, 4.20), spans (1.05, 4.20)–(1.75, 4.20), sill 1.65, head 2.20 above floor
- w-front-bed3: f_b (2.20, 4.20) → se (6.25, 4.20), length 4.05, thickness 0.32, exterior
- w-east-bed3: se (6.25, 4.20) → z06_e (6.25, 0.60), length 3.60, thickness 0.32, exterior
  - window b3-east: centre (6.25, 2.60), spans (6.25, 3.35)–(6.25, 1.85), sill 0.80, head 2.35 above floor
- w-east-ensuite: z06_e (6.25, 0.60) → zm_e (6.25, -1.40), length 2.00, thickness 0.32, exterior
  - window ens-east: centre (6.25, -0.40), spans (6.25, -0.10)–(6.25, -0.70), sill 1.70, head 2.25 above floor
- w-east-primary: zm_e (6.25, -1.40) → ne (6.25, -5.25), length 3.85, thickness 0.32, exterior
  - window pri-east: centre (6.25, -2.50), spans (6.25, -1.85)–(6.25, -3.15), sill 0.75, head 2.35 above floor
- w-back-primary: ne (6.25, -5.25) → b_pri (2.40, -5.25), length 3.85, thickness 0.32, exterior
  - window pri-high: centre (4.30, -5.25), spans (5.20, -5.25)–(3.40, -5.25), sill 1.40, head 2.35 above floor
- w-back-bed2: b_pri (2.40, -5.25) → b_div (-1.00, -5.25), length 3.40, thickness 0.32, exterior
  - window b2-back: centre (1.40, -5.25), spans (2.20, -5.25)–(0.60, -5.25), sill 0.75, head 2.35 above floor
- w-back-great: b_div (-1.00, -5.25) → nw (-6.25, -5.25), length 5.25, thickness 0.32, exterior
  - slider g-slider: centre (-5.15, -5.25), spans (-4.30, -5.25)–(-6.00, -5.25), sill 0.00, head 2.40 above floor
- w-west-great: nw (-6.25, -5.25) → sw (-6.25, 4.20), length 9.45, thickness 0.32, exterior
  - window gw-west: centre (-6.25, 0.20), spans (-6.25, -0.55)–(-6.25, 0.95), sill 0.60, head 2.50 above floor
  - window gw-clerestory: centre (-6.25, 2.55), spans (-6.25, 1.30)–(-6.25, 3.80), sill 2.60, head 3.85 above floor
- i-div-bed2: b_div (-1.00, -5.25) → zm_w (-1.00, -1.40), length 3.85, thickness 0.14
- i-div-hall: zm_w (-1.00, -1.40) → z06_w (-1.00, 0.60), length 2.00, thickness 0.14
  - opening o-hall: centre (-1.00, -0.40), spans (-1.00, -1.20)–(-1.00, 0.40), sill 0.00, head 2.45 above floor
- i-div-entry: z06_w (-1.00, 0.60) → f_div (-1.00, 4.20), length 3.60, thickness 0.14
  - opening o-entry: centre (-1.00, 2.40), spans (-1.00, 1.70)–(-1.00, 3.10), sill 0.00, head 2.45 above floor
- i-entry-bath: f_e (0.60, 4.20) → z06_a (0.60, 0.60), length 3.60, thickness 0.12
- i-bath-bed3: f_b (2.20, 4.20) → z06_b (2.20, 0.60), length 3.60, thickness 0.12
- i-fm-entry: z06_w (-1.00, 0.60) → z06_a (0.60, 0.60), length 1.60, thickness 0.12
  - opening o-entry-hall: centre (-0.20, 0.60), spans (-0.80, 0.60)–(0.40, 0.60), sill 0.00, head 2.45 above floor
- i-fm-bath: z06_a (0.60, 0.60) → z06_b (2.20, 0.60), length 1.60, thickness 0.12
  - door d-bath2: centre (1.70, 0.60), spans (1.35, 0.60)–(2.05, 0.60), sill 0.00, head 2.10 above floor
- i-fm-bed3: z06_b (2.20, 0.60) → z06_c (3.60, 0.60), length 1.40, thickness 0.12
  - door d-bed3: centre (2.80, 0.60), spans (2.38, 0.60)–(3.23, 0.60), sill 0.00, head 2.10 above floor
- i-fm-ensuite: z06_c (3.60, 0.60) → z06_e (6.25, 0.60), length 2.65, thickness 0.12
- i-mb-bed2: zm_w (-1.00, -1.40) → zm_b (2.40, -1.40), length 3.40, thickness 0.12
  - door d-bed2: centre (0.40, -1.40), spans (-0.03, -1.40)–(0.83, -1.40), sill 0.00, head 2.10 above floor
- i-mb-primary: zm_b (2.40, -1.40) → zm_c (3.60, -1.40), length 1.20, thickness 0.12
  - door d-primary: centre (3.00, -1.40), spans (2.58, -1.40)–(3.43, -1.40), sill 0.00, head 2.10 above floor
- i-mb-ensuite: zm_c (3.60, -1.40) → zm_e (6.25, -1.40), length 2.65, thickness 0.12
  - door d-ensuite: centre (5.60, -1.40), spans (5.20, -1.40)–(6.00, -1.40), sill 0.00, head 2.10 above floor
- i-bed2-primary: b_pri (2.40, -5.25) → zm_b (2.40, -1.40), length 3.85, thickness 0.12
- i-hall-ensuite: z06_c (3.60, 0.60) → zm_c (3.60, -1.40), length 2.00, thickness 0.12

## Platforms (decks / terraces)
- front-porch: top y 0.43, polygon (-1.00, 4.20) (-1.00, 6.70) (6.25, 6.70) (6.25, 4.20)
- back-terrace: top y 0.42, polygon (-6.25, -5.25) (-1.50, -5.25) (-1.50, -7.90) (-6.25, -7.90)

## Room maps (20 cm cells; # wall, D door/opening, W window, letters = furniture (see legend), . open floor; x across, z down)

### Great Room (level main) — map x -6.65..-0.60, z -5.65..4.60; column ticks at whole metres (last digit of x shown)
```
         6    5    4    3    2    1
         |    |    |    |    |    |
 -5.6
 -5.4  ##DDDDDDDDD###################
 -5.2  ##DDDDDDDDD###################
 -5.0  ##..........dddddddddddddd.#
 -4.8  ##..........dddddddddddddd.#
 -4.6  ##..........dddddddddddddd.# c
 -4.4  ##.........................# c
 -4.2  ##.........................# c
 -4.0  ##.........................# c
 -3.8  ##.........................# c
 -3.6  ##...........eeeeeeeeeeee..# c
 -3.4  ##...........eeeeeeeeeeee..# c
 -3.2  ##...........eeeeeeeeeeee..# c
 -3.0  ##...........eeeeeeeeeeee..# c
 -2.8  ##...........eeeeeeeeeeee..# c
 -2.6  ##.........................# c
 -2.4  ##............ff..gg..hh...# c
 -2.2  ##............ff..gg..hh...# c
 -2.0  ##.........................#
 -1.8  ##.........................#
 -1.5  ##.........................#
 -1.4  ##......iiiiiiiiiiiii......###
 -1.2  ##......iiiiiiiiiiiii......Dpp
 -1.0  ##......iiiiiiiiiiiii......Dpp
 -0.8  ##......iiiiiiiiiiiii......D
 -0.5  ##......iiiiiiiiiiiii......D
 -0.3  WW......iiiiiiiiiiiii......D
 -0.2  WW......iiiiiiiiiiiii......D
  0.0  WW......iiiiiiiiiiiii......D
  0.3  WW.........................D
  0.5  WW.........................#
  0.7  WW.........................#DD
  0.8  WW...........mm............#
  1.0  ##aaaaaaaaaaamm............#
  1.3  ##aaaaaaaaaaaa.............#
  1.5  WWaaakkkkaajjjjj...........#
  1.7  WWaaakkkkaajjjjj...........#bb
  1.8  WWaaakkkkaajjjjj...........Dbb
  2.0  WWaaakkkkaajjjjj...........Dbb
  2.3  WWaaakkkkaajjjjj...........Dbb
  2.4  WWaaakkkkaajjjjj...........Dbb
  2.7  WWaaaaaaaaajjjjj...........Dbb
  2.8  WWaaaaaaaaajjjjj...........Dbb
  3.1  WWaallaaaaajjjjj...........Dbb
  3.3  WWalllllaaajjjjj...........#bb
  3.4  WWalllllaaajjjjj...........#
  3.7  WWallllaannjjjjj...........#
  3.8  ##aaallaannaaa...........oo#
  4.1  #################WWWWWWW#####D
  4.3  #################WWWWWWW#####D
  4.5
  4.7
```
legend: a=living-rug(rug), b=entry-rug(rug), c=b2-rug(rug), d=k-run(kitchenRun), e=k-island(island), f=k-stool1(barStool), g=k-stool2(barStool), h=k-stool3(barStool), i=dining(diningSet), j=living-sofa(sofa), k=living-table(coffeeTable), l=living-chair(armchair), m=living-lamp(floorLamp), n=living-plant1(plantPot), o=living-plant2(plantPot), p=hall-plant(plantPot)

### Entry (level main) — map x -1.40..1.00, z 0.20..4.60; column ticks at whole metres (last digit of x shown)
```
        1    0
        |    |
  0.3  DD
  0.5  ##DDDDDD###
  0.7  ##DDDDDD###
  0.9  ##......#
  1.1  ##......#
  1.3  ##......#
  1.5  ##......#
  1.7  ##aaaacc#ff
  1.9  DDaaaacc#ff
  2.1  DDaaaacc#ff
  2.3  DDaaaacc#ff
  2.5  DDaaaacc#ff
  2.7  DDaaaacc#
  2.9  DDaaaaaa#ee
  3.1  ##aaaaaa#ee
  3.3  ##......#
  3.5  ##......#
  3.7 b##......#
  3.9 b##......#
  4.1 ###DDDDD####
  4.3 ###DDDDD####
  4.5
```
legend: a=entry-rug(rug), b=living-plant2(plantPot), c=entry-bench(bench), d=entry-art(art on wall), e=b2-toilet(toilet), f=b2-shower(shower)

### Bath (level main) — map x 0.20..2.60, z 0.20..4.60; column ticks at whole metres (last digit of x shown)
```
          1    2
          |    |
  0.3
  0.5 D#####DDD##DD
  0.7 D#####DDD##DD
  0.9  ##.......#
  1.1  ##.......#
  1.3  ##.......#
  1.5  ##.......#
  1.7 b##ffff...#
  1.9 b##ffff...#
  2.1 b##ffff...#gg
  2.3 b##ffff...#gg
  2.5 b##ffff...#gg
  2.7 b##.......#gg
  2.9 a##eee....#gg
  3.1 a##eee....#gg
  3.3  ##.......#gg
  3.5  ##.ddddd.#gg
  3.7  ##.ddddd.#
  3.9  ##.ddddd.#
  4.1 D###WWWW#####
  4.3 D###WWWW#####
  4.5
```
legend: a=entry-rug(rug), b=entry-bench(bench), c=entry-art(art on wall), d=b2-vanity(vanity), e=b2-toilet(toilet), f=b2-shower(shower), g=b3-dresser(dresser)

### Bedroom 3 (level main) — map x 1.80..6.65, z 0.20..4.60; column ticks at whole metres (last digit of x shown)
```
       2    3    4    5    6
       |    |    |    |    |
  0.3         #    ccccc dd##
  0.5 D##DDDD################
  0.7 D##DDDD################
  0.9  #.................kk##
  1.1  #...................##
  1.3  #...................##
  1.5  #....aaeeeeeeeeeaa..##
  1.7  #....aaeeeeeeeeeaa..##
  1.9  #....aaeeeeeeeeeaa..WW
  2.1  #jjj.aaeeeeeeeeeaa..WW
  2.3  #jjj.aaeeeeeeeeeaa..WW
  2.5  #jjj.aaeeeeeeeeeaa..WW
  2.7  #jjj.aaeeeeeeeeeaa..WW
  2.9  #jjj.aaeeeeeeeeeaa..WW m
  3.1  #jjj.aaeeeeeeeeeaa..WW m
  3.3  #jjj...eeeeeeeee....WW m
  3.5 b#jjj...eeeeeeeee....## m
  3.7 b#....ggeeeeeeeeeff..## m
  3.9 b#....igeeeeeeeeefh..## m
  4.1 ####################### m
  4.3 ####################### m
  4.5                 llllll  m
```
legend: a=b3-rug(rug), b=b2-vanity(vanity), c=ens-vanity(vanity), d=ens-toilet(toilet), e=b3-bed(bed), f=b3-ns1(nightstand), g=b3-ns2(nightstand), h=b3-lamp1(tableLamp), i=b3-lamp2(tableLamp), j=b3-dresser(dresser), k=b3-plant(plantPot), l=p-urn1(planterUrn), m=ac-1(model:aircon)

### Hall (level main) — map x -1.40..4.00, z -1.80..1.00; column ticks at whole metres (last digit of x shown)
```
        1    0    1    2    3
        |    |    |    |    |
 -1.7  ##               #
 -1.5  ######DDDD#########DDDD###
 -1.3  ##...............#.....#cc
 -1.1  DDbb...................#cc
 -0.9  DDbb...................#cc
 -0.7  DD.....................#cc
 -0.5  DD.....................#cc
 -0.3  DD.....................#
 -0.1  DD.....................#
  0.1  DD.....................#
  0.3  DD.....................#
  0.5  ##DDDDDD#####DDD##DDDD####
  0.7  ##      #
  0.9  ##      #
```
legend: a=hall-art(art on wall), b=hall-plant(plantPot), c=ens-shower(shower)

### Primary Bath (level main) — map x 3.20..6.65, z -1.80..1.00; column ticks at whole metres (last digit of x shown)
```
          4    5    6
          |    |    |
 -1.7               ##
 -1.5 D#########DDDD##
 -1.3   ddddd.......##
 -1.1   ddddd.......##
 -0.9   ddddd.......##
 -0.7  addddd.......WW
 -0.5  addddd.......WW
 -0.3  a............WW
 -0.1  a..........cc##
  0.1   ....bbbbb.cc##
  0.3   ....bbbbb.cc##
  0.5 ################
  0.7             ee##
  0.9             ee##
```
legend: a=hall-art(art on wall), b=ens-vanity(vanity), c=ens-toilet(toilet), d=ens-shower(shower), e=b3-plant(plantPot)

### Bedroom 2 (level main) — map x -1.40..2.80, z -5.65..-1.00; column ticks at whole metres (last digit of x shown)
```
        1    0    1    2
        |    |    |    |
 -5.6
 -5.4 ##########WWWWWWWW###
 -5.2 ##########WWWWWWWW###
 -5.0 b##...............#ii
 -4.8 b##...............#ii
 -4.6 b##.aaaaaaaaaa...g#
 -4.4  ##.aaaaaaaaaa...e#
 -4.2  ##.addddddddddddd#
 -4.0  ##.addddddddddddd#
 -3.8  ##.addddddddddddd#
 -3.6  ##.addddddddddddd#
 -3.4  ##.addddddddddddd#
 -3.2  ##.addddddddddddd#
 -3.0  ##.addddddddddddd#
 -2.8  ##.addddddddddddd#
 -2.6  ##.addddddddddddd#
 -2.4  ##.aaaaaaaaaa...f#
 -2.2  ##.aaaaaaaaaa...h#
 -2.0  ##..............f#
 -1.8  ##...............#
 -1.5  ##...............#
 -1.4  ######DDDD#########D
 -1.2  DDcc
 -1.0  DDcc
```
legend: a=b2-rug(rug), b=k-run(kitchenRun), c=hall-plant(plantPot), d=b2-bed(bed), e=b2-ns1(nightstand), f=b2-ns2(nightstand), g=b2-lamp1(tableLamp), h=b2-lamp2(tableLamp), i=pri-plant(plantPot)

### Primary Suite (level main) — map x 2.00..6.65, z -5.65..-1.00; column ticks at whole metres (last digit of x shown)
```
      2    3    4    5    6
      |    |    |    |    |
 -5.6
 -5.4 W######WWWWWWWWW######
 -5.2 W######WWWWWWWWW######
 -5.0   mmikihhhhhhhhhhhjl##
 -4.8   mmiiihhhhhhhhhhhjj##
 -4.6 fd.....hhhhhhhhhhh..##
 -4.4 dd...aahhhhhhhhhhhaa##
 -4.2 cc...aahhhhhhhhhhhaa##
 -4.0 cc...aahhhhhhhhhhhaa##
 -3.8 cc...aahhhhhhhhhhhaa##
 -3.6 cc...aahhhhhhhhhhhaa##
 -3.4 cc...aahhhhhhhhhhhaa##
 -3.2 cc...aahhhhhhhhhhhaa##
 -3.0 cc...aahhhhhhhhhhhaaWW
 -2.8 cc...aahhhhhhhhhhhaaWW
 -2.6 cc...aahhhhhhhhhhhaaWW
 -2.4 ee..................WW
 -2.2 ge..................WW
 -2.0 ee..................WW
 -1.8   ..................##
 -1.5   ..................##
 -1.4 ###DDDD#########DDDD##
 -1.2         bbbbb       ##
 -1.0         bbbbb       ##
```
legend: a=pri-rug(rug), b=ens-shower(shower), c=b2-bed(bed), d=b2-ns1(nightstand), e=b2-ns2(nightstand), f=b2-lamp1(tableLamp), g=b2-lamp2(tableLamp), h=pri-bed(bed), i=pri-ns1(nightstand), j=pri-ns2(nightstand), k=pri-lamp1(tableLamp), l=pri-lamp2(tableLamp), m=pri-plant(plantPot)

## Furniture now (world footprint corners and height)
- k-run kitchenRun at (-2.60, -4.77) rot 0 p {"len":2.8,"sinkAt":0.2,"rangeAt":-0.9,"uppers":"none","fridge":true} → footprint (-4.00, -5.09) (-1.20, -5.09) (-1.20, -4.43) (-4.00, -4.43), height 2.30
- k-island island at (-2.60, -3.10) rot 0 p {"len":2.4,"seats":3} → footprint (-3.80, -3.64) (-1.40, -3.64) (-1.40, -2.58) (-3.80, -2.58), height 0.91
- k-stool1 barStool at (-3.40, -2.30) rot 180 → footprint (-3.23, -2.13) (-3.57, -2.13) (-3.57, -2.47) (-3.23, -2.47), height 0.65
- k-stool2 barStool at (-2.60, -2.30) rot 180 → footprint (-2.43, -2.13) (-2.77, -2.13) (-2.77, -2.47) (-2.43, -2.47), height 0.65
- k-stool3 barStool at (-1.80, -2.30) rot 180 → footprint (-1.63, -2.13) (-1.97, -2.13) (-1.97, -2.47) (-1.63, -2.47), height 0.65
- k-pend1 pendant at (-3.20, -3.10) rot 0 y ceiling p {"style":"dome","drop":2.7} → footprint (-3.40, -3.30) (-3.00, -3.30) (-3.00, -2.90) (-3.40, -2.90), height 2.87
- k-pend2 pendant at (-2.00, -3.10) rot 0 y ceiling p {"style":"dome","drop":2.6} → footprint (-2.20, -3.30) (-1.80, -3.30) (-1.80, -2.90) (-2.20, -2.90), height 2.77
- dining diningSet at (-3.62, -0.65) rot 0 p {"len":1.9,"wid":0.9,"chairs":6} → footprint (-4.95, -1.47) (-2.30, -1.47) (-2.30, 0.17) (-4.95, 0.17), height 0.78
- dining-pend pendant at (-3.62, -0.65) rot 0 y ceiling p {"style":"globe","table":"dining","drop":2.5,"dia":0.45} → footprint (-3.85, -0.87) (-3.40, -0.87) (-3.40, -0.43) (-3.85, -0.43), height 2.95
- living-rug rug at (-4.87, 2.55) rot -90 p {"len":3,"wid":2.4} → footprint (-3.67, 1.05) (-3.67, 4.05) (-6.08, 4.05) (-6.08, 1.05), height 0.01
- living-sofa sofa at (-3.68, 2.55) rot -90 p {"style":"track","len":2.6,"seats":2,"legs":true} → footprint (-3.19, 1.25) (-3.19, 3.85) (-4.18, 3.85) (-4.18, 1.25), height 0.84
- living-table coffeeTable at (-5.03, 1.90) rot -90 p {"style":"plinth","shape":"oval","material":"stone","len":1.1} → footprint (-4.68, 1.35) (-4.68, 2.45) (-5.37, 2.45) (-5.37, 1.35), height 0.36
- living-art art at (-4.62, 4.03) rot 180 y 1.55 p {"w":1.53,"h":0.85,"seed":11} → footprint (-4.04, 4.03) (-5.20, 4.03) (-5.20, 4.01) (-4.04, 4.01), height 0.85
- living-chair armchair at (-5.36, 3.40) rot 157 p {"style":"track","arm":"slope","depth":0.8,"fabricFinish":"clay"} → footprint (-5.13, 3.96) (-5.92, 3.62) (-5.59, 2.87) (-4.81, 3.20), height 0.84
- living-lamp floorLamp at (-3.74, 0.86) rot 0 p {"boundShade":true} → footprint (-3.93, 0.67) (-3.55, 0.67) (-3.55, 1.05) (-3.93, 1.05), height 1.60
- living-plant1 plantPot at (-4.48, 3.67) rot 180 p {"h":1.14} → footprint (-4.26, 3.91) (-4.64, 3.91) (-4.64, 3.47) (-4.26, 3.47), height 0.99
- living-plant2 plantPot at (-1.31, 3.88) rot -90 p {"h":1.1} → footprint (-1.08, 3.66) (-1.08, 4.03) (-1.52, 4.03) (-1.52, 3.66), height 0.95
- entry-bench bench at (0.20, 2.20) rot -90 p {"len":1.3} → footprint (0.39, 1.57) (0.39, 2.83) (0.01, 2.83) (0.01, 1.57), height 0.45
- entry-art art at (0.52, 2.20) rot -90 y 1.40 p {"w":1,"h":1.1,"seed":8} → footprint (0.52, 1.79) (0.52, 2.61) (0.50, 2.61) (0.50, 1.79), height 1.10
- entry-rug rug at (-0.20, 2.40) rot 0 p {"len":1.2,"wid":1.8} → footprint (-0.80, 1.50) (0.40, 1.50) (0.40, 3.30) (-0.80, 3.30), height 0.01
- hall-art art at (3.52, -0.40) rot -90 y 1.50 p {"w":1,"h":0.8,"seed":11} → footprint (3.52, -0.89) (3.52, 0.09) (3.50, 0.09) (3.50, -0.89), height 0.80
- hall-plant plantPot at (-0.65, -1.05) rot 0 p {"h":1} → footprint (-0.86, -1.28) (-0.50, -1.28) (-0.50, -0.85) (-0.86, -0.85), height 0.87
- b2-vanity vanity at (1.48, 3.70) rot 180 p {"len":1.1,"sinks":1,"mirror":false} → footprint (2.03, 3.97) (0.93, 3.97) (0.93, 3.44) (2.03, 3.44), height 0.91
- b2-toilet toilet at (1.02, 2.99) rot 90 → footprint (0.67, 3.18) (0.67, 2.80) (1.33, 2.80) (1.33, 3.18), height 0.75
- b2-shower shower at (1.09, 2.13) rot 90 p {"w":1,"d":0.85} → footprint (0.66, 2.63) (0.66, 1.63) (1.52, 1.63) (1.52, 2.63), height 2.13
- ens-vanity vanity at (4.94, 0.26) rot 180 p {"len":1.05,"sinks":1} → footprint (5.46, 0.53) (4.42, 0.53) (4.42, 0.00) (5.46, 0.00), height 1.64
- ens-toilet toilet at (5.77, 0.19) rot 180 → footprint (5.96, 0.53) (5.58, 0.53) (5.58, -0.13) (5.96, -0.13), height 0.75
- ens-shower shower at (4.17, -0.81) rot 90 p {"w":1,"d":1} → footprint (3.67, -0.31) (3.67, -1.31) (4.67, -1.31) (4.67, -0.31), height 2.13
- b3-bed bed at (4.33, 2.41) rot 180 p {"size":"queen"} → footprint (5.21, 4.03) (3.45, 4.03) (3.45, 1.33) (5.21, 1.33), height 1.16
- b3-ns1 nightstand at (5.46, 3.84) rot 180 p {"w":0.4} → footprint (5.66, 4.04) (5.26, 4.04) (5.26, 3.63) (5.66, 3.63), height 0.52
- b3-ns2 nightstand at (3.16, 3.84) rot 180 p {"w":0.4} → footprint (3.36, 4.04) (2.96, 4.04) (2.96, 3.63) (3.36, 3.63), height 0.52
- b3-lamp1 tableLamp at (5.46, 3.84) rot 0 y 0.97 → footprint (5.36, 3.73) (5.56, 3.73) (5.56, 3.94) (5.36, 3.94), height 0.55
- b3-lamp2 tableLamp at (3.16, 3.84) rot 0 y 0.97 → footprint (3.06, 3.73) (3.26, 3.73) (3.26, 3.94) (3.06, 3.94), height 0.55
- b3-dresser dresser at (2.51, 2.77) rot 90 p {"len":1.5} → footprint (2.27, 3.52) (2.27, 2.02) (2.75, 2.02) (2.75, 3.52), height 0.78
- b3-rug rug at (4.33, 2.23) rot 180 p {"len":2.65,"wid":1.8} → footprint (5.66, 3.13) (3.01, 3.13) (3.01, 1.33) (5.66, 1.33), height 0.01
- b3-art art at (4.33, 4.04) rot 180 y 1.81 p {"w":1.2,"h":0.8,"seed":6} → footprint (4.85, 4.04) (3.81, 4.04) (3.81, 4.01) (4.85, 4.01), height 0.80
- b3-plant plantPot at (5.87, 0.89) rot -90 p {"h":0.9} → footprint (6.08, 0.70) (6.08, 1.04) (5.68, 1.04) (5.68, 0.70), height 0.79
- b2-bed bed at (0.71, -3.31) rot -90 p {"size":"queen"} → footprint (2.33, -4.19) (2.33, -2.43) (-0.37, -2.43) (-0.37, -4.19), height 1.16
- b2-ns1 nightstand at (2.13, -4.46) rot -90 p {"w":0.5} → footprint (2.34, -4.71) (2.34, -4.21) (1.93, -4.21) (1.93, -4.71), height 0.52
- b2-ns2 nightstand at (2.13, -2.14) rot -90 p {"w":0.5} → footprint (2.34, -2.39) (2.34, -1.89) (1.93, -1.89) (1.93, -2.39), height 0.52
- b2-lamp1 tableLamp at (2.13, -4.46) rot 0 y 0.97 → footprint (2.03, -4.56) (2.24, -4.56) (2.24, -4.36) (2.03, -4.36), height 0.55
- b2-lamp2 tableLamp at (2.13, -2.14) rot 0 y 0.97 → footprint (2.03, -2.24) (2.24, -2.24) (2.24, -2.04) (2.03, -2.04), height 0.55
- b2-rug rug at (0.43, -3.31) rot -90 p {"len":2.65,"wid":2} → footprint (1.43, -4.64) (1.43, -1.98) (-0.57, -1.98) (-0.57, -4.64), height 0.01
- b2-art art at (2.34, -3.31) rot -90 y 1.81 p {"w":1.2,"h":0.8,"seed":6} → footprint (2.34, -3.83) (2.34, -2.79) (2.31, -2.79) (2.31, -3.83), height 0.80
- pri-bed bed at (4.53, -3.46) rot 0 p {"size":"king"} → footprint (3.48, -5.08) (5.57, -5.08) (5.57, -2.38) (3.48, -2.38), height 1.16
- pri-ns1 nightstand at (3.12, -4.88) rot 0 p {"w":0.5} → footprint (2.87, -5.09) (3.37, -5.09) (3.37, -4.68) (2.87, -4.68), height 0.52
- pri-ns2 nightstand at (5.84, -4.88) rot 0 p {"w":0.5} → footprint (5.59, -5.09) (6.09, -5.09) (6.09, -4.68) (5.59, -4.68), height 0.52
- pri-lamp1 tableLamp at (3.12, -4.88) rot 0 y 0.97 → footprint (3.02, -4.99) (3.22, -4.99) (3.22, -4.78) (3.02, -4.78), height 0.55
- pri-lamp2 tableLamp at (5.84, -4.88) rot 0 y 0.97 → footprint (5.74, -4.99) (5.94, -4.99) (5.94, -4.78) (5.74, -4.78), height 0.55
- pri-rug rug at (4.53, -3.38) rot 0 p {"len":3,"wid":2} → footprint (3.03, -4.38) (6.03, -4.38) (6.03, -2.38) (3.03, -2.38), height 0.01
- pri-art art at (2.47, -3.28) rot 90 y 1.60 p {"w":1.4,"h":0.7,"seed":3} → footprint (2.46, -2.83) (2.46, -3.73) (2.49, -3.73) (2.49, -2.83), height 0.70
- pri-plant plantPot at (2.70, -4.83) rot 0 p {"h":1.2} → footprint (2.47, -5.09) (2.86, -5.09) (2.86, -4.63) (2.47, -4.63), height 1.03
- p-sofa outdoorSofa at (2.00, 5.25) rot 180 p {"len":2.1} → footprint (3.05, 5.68) (0.95, 5.68) (0.95, 4.82) (3.05, 4.82), height 0.88
- p-table outdoorCoffeeTable at (2.00, 6.05) rot 0 → footprint (1.46, 5.77) (2.54, 5.77) (2.54, 6.33) (1.46, 6.33), height 0.72
- p-chair1 outdoorChair at (4.05, 5.05) rot 180 → footprint (4.48, 5.48) (3.62, 5.48) (3.62, 4.62) (4.48, 4.62), height 0.88
- p-urn1 planterUrn at (5.55, 4.98) rot 0 p {"h":0.75,"seed":4} → footprint (4.94, 4.37) (6.19, 4.37) (6.19, 5.61) (4.94, 5.61), height 1.70
- p-urn2 planterUrn at (5.65, 6.27) rot 0 p {"h":0.6,"seed":5} → footprint (5.08, 5.62) (6.23, 5.62) (6.23, 6.91) (5.08, 6.91), height 1.57
- p-bowl lowPlanter at (3.90, 5.90) rot 0 → footprint (3.60, 5.60) (4.20, 5.60) (4.20, 6.20) (3.60, 6.20), height 0.57
- ac-1 model:aircon at (6.70, 3.60) rot -90 → footprint (6.92, 2.72) (6.92, 4.51) (6.54, 4.51) (6.54, 2.72), height 0.92
- t-sofa outdoorSofa at (-3.90, -6.80) rot 180 p {"len":2.1} → footprint (-2.85, -6.37) (-4.95, -6.37) (-4.95, -7.23) (-2.85, -7.23), height 0.88
- t-table outdoorCoffeeTable at (-3.90, -7.60) rot 0 → footprint (-4.44, -7.88) (-3.36, -7.88) (-3.36, -7.32) (-4.44, -7.32), height 0.72
- t-chair outdoorChair at (-5.70, -6.90) rot 90 → footprint (-6.13, -6.47) (-6.13, -7.33) (-5.27, -7.33) (-5.27, -6.47), height 0.88
- t-urn planterUrn at (-2.00, -7.40) rot 0 p {"h":0.7,"seed":9} → footprint (-2.61, -8.03) (-1.42, -8.03) (-1.42, -6.80) (-2.61, -6.80), height 1.67
- t-plant plantPot at (-6.00, -7.50) rot 0 p {"h":1} → footprint (-6.21, -7.73) (-5.85, -7.73) (-5.85, -7.30) (-6.21, -7.30), height 0.87

## Lint violations now (0)
