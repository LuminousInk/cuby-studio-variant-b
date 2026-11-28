# Layout brief: LA Rebuild (la-rebuild)

World plan coordinates in metres (x → east/right, z → south/front). Heights are absolute unless stated.

## Level 'main' (Main level), floor at y = 0.45, flat ceiling 2.80 m above the floor

### Rooms
- garage "Garage" (garage): x 0.00..3.40, z -3.40..3.20; polygon (0.00, 3.20) (3.40, 3.20) (3.40, -3.40) (0.00, -3.40)
- great "Great Room" (living, vaulted): x 3.40..9.95, z -3.40..3.20; polygon (3.40, 3.20) (8.25, 3.20) (9.65, 3.20) (9.95, 3.20) (9.95, -0.81) (8.20, -0.81) (8.20, -3.40) (3.40, -3.40)
- hall "Hall + Dining Nook" (hall): x 9.95..12.41, z -3.40..3.20; polygon (9.95, 3.20) (11.75, 3.20) (11.75, -0.81) (12.41, -0.81) (12.41, -3.40) (9.95, -3.40)
- bath "Bath" (bath): x 8.20..9.95, z -3.40..-0.81; polygon (8.20, -0.81) (9.95, -0.81) (9.95, -3.40) (8.20, -3.40)
- bedroom "Bedroom" (bed): x 11.75..15.74, z -2.00..3.20; polygon (11.75, 3.20) (15.74, 3.20) (15.74, -2.00) (11.75, -2.00)
- master "Primary Suite" (bed): x 12.41..15.74, z -6.15..-2.00; polygon (12.41, -2.00) (15.74, -2.00) (15.74, -6.15) (12.41, -6.15)

### Walls (centre lines; faces are ± thickness/2) and openings
- w-gar-front: fl (0.00, 3.20) → gf (3.40, 3.20), length 3.40, thickness 0.32, exterior
  - garage gar-door: centre (1.70, 3.20), spans (0.40, 3.20)–(3.00, 3.20), sill 0.00, head 2.30 above floor
- w-front-a: gf (3.40, 3.20) → fe1 (8.25, 3.20), length 4.85, thickness 0.32, exterior
  - window k-win: centre (4.60, 3.20), spans (4.05, 3.20)–(5.15, 3.20), sill 1.10, head 2.30 above floor
  - window l-win-a: centre (6.00, 3.20), spans (5.35, 3.20)–(6.65, 3.20), sill 0.70, head 2.35 above floor
  - window l-win-b: centre (7.45, 3.20), spans (6.80, 3.20)–(8.10, 3.20), sill 0.70, head 2.35 above floor
- w-front-entry: fe1 (8.25, 3.20) → fe2 (9.65, 3.20), length 1.40, thickness 0.32, exterior
  - door entry: centre (8.95, 3.20), spans (8.43, 3.20)–(9.48, 3.20), sill 0.00, head 2.15 above floor
- w-front-b: fe2 (9.65, 3.20) → fh (9.95, 3.20), length 0.30, thickness 0.32, exterior
- w-front-hall: fh (9.95, 3.20) → fh2 (11.75, 3.20), length 1.80, thickness 0.32, exterior
  - window hall-win: centre (10.85, 3.20), spans (10.45, 3.20)–(11.25, 3.20), sill 1.50, head 2.30 above floor
- w-front-bed: fh2 (11.75, 3.20) → fr (15.74, 3.20), length 3.99, thickness 0.32, exterior
  - window bed-win: centre (13.75, 3.20), spans (12.45, 3.20)–(15.05, 3.20), sill 0.75, head 2.35 above floor
- w-east-bed: fr (15.74, 3.20) → es (15.74, -2.00), length 5.20, thickness 0.32, exterior
  - window bed-east-win: centre (15.74, 0.80), spans (15.74, 1.45)–(15.74, 0.15), sill 0.90, head 2.30 above floor
- w-east-master: es (15.74, -2.00) → br (15.74, -6.15), length 4.15, thickness 0.32, exterior
  - window m-east-win: centre (15.74, -4.00), spans (15.74, -3.25)–(15.74, -4.75), sill 0.80, head 2.30 above floor
- w-master-back: br (15.74, -6.15) → bm (12.41, -6.15), length 3.33, thickness 0.32, exterior
  - window m-back-win: centre (14.44, -6.15), spans (15.14, -6.15)–(13.74, -6.15), sill 0.90, head 2.35 above floor
- w-master-west: bm (12.41, -6.15) → bi (12.41, -3.40), length 2.75, thickness 0.32, exterior
  - slider m-slider: centre (12.41, -4.80), spans (12.41, -5.70)–(12.41, -3.90), sill 0.00, head 2.20 above floor
- w-back-hall: bi (12.41, -3.40) → bj (9.95, -3.40), length 2.46, thickness 0.32, exterior
  - window nook-win: centre (11.21, -3.40), spans (11.66, -3.40)–(10.76, -3.40), sill 1.50, head 2.30 above floor
- w-back-bath: bj (9.95, -3.40) → be (8.20, -3.40), length 1.75, thickness 0.32, exterior
  - window bath-win: centre (9.25, -3.40), spans (9.60, -3.40)–(8.90, -3.40), sill 1.60, head 2.25 above floor
- w-back-living: be (8.20, -3.40) → gb (3.40, -3.40), length 4.80, thickness 0.32, exterior
  - slider deck-slider: centre (7.00, -3.40), spans (8.00, -3.40)–(6.00, -3.40), sill 0.00, head 2.25 above floor
- w-back-garage: gb (3.40, -3.40) → bl (0.00, -3.40), length 3.40, thickness 0.32, exterior
  - window gar-back-win: centre (1.70, -3.40), spans (2.15, -3.40)–(1.25, -3.40), sill 1.80, head 2.40 above floor
- w-west-garage: bl (0.00, -3.40) → fl (0.00, 3.20), length 6.60, thickness 0.32, exterior
  - window gar-west-win: centre (0.00, 1.20), spans (0.00, 0.75)–(0.00, 1.65), sill 1.70, head 2.40 above floor
- i-garage: gf (3.40, 3.20) → gb (3.40, -3.40), length 6.60, thickness 0.20, exterior
  - door man-door: centre (3.40, 2.00), spans (3.40, 2.45)–(3.40, 1.55), sill 0.00, head 2.10 above floor
- i-hall-w: fh (9.95, 3.20) → hj1 (9.95, -0.81), length 4.01, thickness 0.12
- i-bath-n: bw (8.20, -0.81) → hj1 (9.95, -0.81), length 1.75, thickness 0.12
- i-bath-e: hj1 (9.95, -0.81) → bj (9.95, -3.40), length 2.59, thickness 0.12
  - door d-bath: centre (9.95, -2.68), spans (9.95, -2.28)–(9.95, -3.08), sill 0.00, head 2.10 above floor
- i-bath-w: bw (8.20, -0.81) → be (8.20, -3.40), length 2.59, thickness 0.12
- i-bed-w1: fh2 (11.75, 3.20) → hj2 (11.75, -0.81), length 4.01, thickness 0.12
  - door d-bed: centre (11.75, 0.20), spans (11.75, 0.63)–(11.75, -0.22), sill 0.00, head 2.10 above floor
- i-bed-w2: hj2 (11.75, -0.81) → bdm (11.75, -2.00), length 1.19, thickness 0.12
- i-hall-ne: hj2 (11.75, -0.81) → hj3 (12.41, -0.81), length 0.66, thickness 0.12
- i-mst-w1: hj3 (12.41, -0.81) → mdm (12.41, -2.00), length 1.19, thickness 0.32
- i-mst-w2: mdm (12.41, -2.00) → bi (12.41, -3.40), length 1.40, thickness 0.32
  - door d-master: centre (12.41, -2.75), spans (12.41, -2.33)–(12.41, -3.17), sill 0.00, head 2.10 above floor
- i-bed-mst: mdm (12.41, -2.00) → es (15.74, -2.00), length 3.33, thickness 0.12
- i-bed-s: bdm (11.75, -2.00) → mdm (12.41, -2.00), length 0.66, thickness 0.12

## Platforms (decks / terraces)
- deck: top y 0.43, polygon (5.96, -3.40) (5.96, -6.85) (12.41, -6.85) (12.41, -3.40)
- landing: top y 0.42, polygon (8.25, 3.20) (8.25, 4.40) (9.65, 4.40) (9.65, 3.20)

## Room maps (20 cm cells; # wall, D door/opening, W window, letters = furniture (see legend), . open floor; x across, z down)

### Garage (level main) — map x -0.40..3.80, z -3.80..3.60; column ticks at whole metres (last digit of x shown)
```
        0    1    2    3
        |    |    |    |
 -3.7
 -3.5  #######WWWWW########
 -3.3  #######WWWWW########
 -3.1  ##...............##b
 -2.9  ##...............##b
 -2.7  ##...............##b
 -2.5  ##...............##b
 -2.3  ##...............##b
 -2.1  ##...............##b
 -1.9  ##...............##b
 -1.7  ##...............##b
 -1.5  ##...............##b
 -1.3  ##...............##b
 -1.1  ##...............##b
 -0.9  ##...............##b
 -0.7  ##...............##b
 -0.5  ##aa.............##b
 -0.3  ##aa.............##b
 -0.1  ##aa.............##b
  0.1  ##aa.............##b
  0.3  ##aa.............##b
  0.5  ##aa.............##b
  0.7  ##...............##b
  0.9  WW...............##b
  1.1  WW...............##b
  1.3  WW...............##
  1.5  WW...............##
  1.7  ##...............DD
  1.9  ##...............DD
  2.1  ##...............DD
  2.3  ##...............DD
  2.5  ##...............##
  2.7  ##...............##
  2.9  ##...............##
  3.1  ###DDDDDDDDDDDDD####
  3.3  ###DDDDDDDDDDDDD####
  3.5
```
legend: a=gshelves(shelving), b=krun(kitchenRun)

### Great Room (level main) — map x 3.00..10.35, z -3.80..3.60; column ticks at whole metres (last digit of x shown)
```
      3    4    5    6    7    8    9    0
      |    |    |    |    |    |    |    |
 -3.7
 -3.5 ###############DDDDDDDDDD####WWWW####
 -3.3 ###############DDDDDDDDDD####WWWW####
 -3.1  ##bbb...................#ttt     #
 -2.9  ##bbb...................#ttt     D
 -2.7  ##bbb...................#ttt     D
 -2.5  ##bbb...................#ttt     D
 -2.3  ##bbb...................#        D
 -2.1  ##bbb...................#     uuu#
 -1.9  ##bbb...ccccc...........#     uuu#
 -1.7  ##bbb...ccccc...........#vvvvvvvv#
 -1.5  ##bbb...ccccc...........#vvvvvvvv#
 -1.3  ##bbb...ccccc.dd........#vvvvvvvv#
 -1.1  ##bbb...ccccc.dd........#vvvvvvvv#
 -0.9  ##bbb...ccccc.ee........##########
 -0.7  ##bbb...ccccc.ee...mmmmm.......pp#
 -0.5  ##bbb...ccccc.ff..ammmmmaaaaaa.pp#
 -0.3  ##bbb...ccccc.ff..aammmmaaaaaa.pp#
 -0.1  ##bbb...ccccc.....aammmmaaaaaa...#
  0.1  ##bbb...ccccc.....aamaaaaaaaaa.nn#
  0.3  ##bbb...ccccc.....aaaaaaaaaaaa.nn#
  0.5  ##bbb.............aaaaallllaaa.nn#
  0.7  ##bbb.............aaaaallllaaa.nn#
  0.9  ##bbb.............aaaaallllaaa.nn#
  1.1  ##bbb...jj.hh.....aaaaallllaaa.nn#
  1.3  ##......jj.hh.....aaaaaaaaaaaa.nn#rr
  1.5  ##.....qqqqqqq.kkkkkkkkkkkaaaa.nn#rr
  1.7  DD.....qqqqqqq.kkkkkkkkkkkaaaa.nn#rr
  1.9  DD.....qqqqqqq.kkkkkkkkkkkaaaa.nn#rr
  2.1  DD.....qqqqqqq.kkkkkkkkkkkaaaa...#rr
  2.3  DD......ii.gg..kkkkkkkkkkkaaaa...#rr
  2.5  ##......ii.gg....................#
  2.7  ##..............oo...............#ss
  2.9  ##..............oo...............#ss
  3.1 #####WWWWWW#WWWWWW#WWWWWW##DDDDD#####
  3.3 #####WWWWWW#WWWWWW#WWWWWW##DDDDD#####
  3.5                     wwwwwww
```
legend: a=lrug(rug), b=krun(kitchenRun), c=kisl(island), d=ks1(barStool), e=ks2(barStool), f=ks3(barStool), g=dc1(diningChair), h=dc2(diningChair), i=dc3(diningChair), j=dc4(diningChair), k=lsofa(sofa), l=lct(coffeeTable), m=llounge(model:lounge_chair), n=lfire(fireplace), o=flamp(floorLamp), p=lplant(plantPot), q=dtable2(diningTable), r=hdesk(desk), s=hchair(diningChair), t=bvan(vanity), u=btoilet(toilet), v=bshower(shower), w=furn1(planterUrn)

### Hall + Dining Nook (level main) — map x 9.55..12.81, z -3.80..3.60; column ticks at whole metres (last digit of x shown)
```
        0    1    2
        |    |    |
 -3.7              ##
 -3.5 ######WWWWW####
 -3.3 ######WWWWW####
 -3.1  ##....hh....DD
 -2.9  DD....hh....DD
 -2.7  DD..........DD
 -2.5  DD..........DD
 -2.3  DD..........##
 -2.1 l##........######
 -1.9 l##......gg#.## i
 -1.7 m##......gg#.## j
 -1.5 m##......gg#.##
 -1.3 m##......gg#.##
 -1.1 m##......gg#.##
 -0.9 ###......gg#### a
 -0.7 d##......gg# ## a
 -0.5 d##........#    a
 -0.3 d##........#    a
 -0.1  ##........D    a
  0.1 b##........D    a
  0.3 b##........D    a
  0.5 b##........D    a
  0.7 b##........#    a
  0.9 b##........#    a
  1.1 b##........#
  1.3 b##eeeeee..#
  1.5 b##eeeeee..#
  1.7 b##eeeeee..#kk
  1.9 b##eeeeee..#kk
  2.1  ##eeeeee..#kk
  2.3  ##eeeeee..#kk
  2.5  ##........#kk
  2.7  ##ff......#kk
  2.9  ##ff......#kk
  3.1 #####WWW#######WW
  3.3 #####WWW#######WW
  3.5
```
legend: a=brug(rug), b=lfire(fireplace), c=lart(art on wall), d=lplant(plantPot), e=hdesk(desk), f=hchair(diningChair), g=hbench(bench), h=hplant(plantPot), i=bns1(nightstand), j=blamp1(tableLamp), k=bdresser(dresser), l=btoilet(toilet), m=bshower(shower)

### Bath (level main) — map x 7.80..10.35, z -3.80..-0.41; column ticks at whole metres (last digit of x shown)
```
       8    9    0
       |    |    |
 -3.7
 -3.5 D#####WWW####
 -3.3 D#####WWW####
 -3.1  ##dd.....#
 -2.9  ##dd.....D
 -2.7  ##dd.....D
 -2.5  ##dd.....D
 -2.3  ##.......D
 -2.1  ##....eee#
 -1.9  ##....eee#
 -1.7  ##fffffff#
 -1.5  ##fffffff#
 -1.3  ##fffffff#
 -1.1  ##fffffff#
 -0.9  ##########
 -0.7 b       cc#
 -0.5 baaaaaa cc#
```
legend: a=lrug(rug), b=llounge(model:lounge_chair), c=lplant(plantPot), d=bvan(vanity), e=btoilet(toilet), f=bshower(shower)

### Bedroom (level main) — map x 11.35..16.14, z -2.40..3.60; column ticks at whole metres (last digit of x shown)
```
         2    3    4    5    6
         |    |    |    |    |
 -2.3     ##    kkkkkkkkklm##
 -2.1  ######################
 -1.9 b##.##.ddcccccccccee.##
 -1.7 b##.##.fdccccccccceg.##
 -1.5 b##.##...ccccccccc...##
 -1.3 b##.##...ccccccccc...##
 -1.1 b##.##...ccccccccc...##
 -0.9 b#####.aacccccccccaa.##
 -0.7 b##.##.aacccccccccaa.##
 -0.5  ##....aacccccccccaa.##
 -0.3  ##....aacccccccccaa.##
 -0.1  DD....aacccccccccaa.##
  0.1  DD....aacccccccccaa.##
  0.3  DD....aacccccccccaa.WW
  0.5  DD....aacccccccccaa.WW
  0.7  ##....aacccccccccaa.WW
  0.9  ##....aaaiiiiiiiaaa.WW
  1.1  ##.......iiiiiii....WW
  1.3  ##..................WW
  1.5  ##..................##
  1.7  ##hh................##
  1.9  ##hh................##
  2.1  ##hh................##
  2.3  ##hh................##
  2.5  ##hh................##
  2.7  ##hh..............jj##
  2.9  ##hh..............jj##
  3.1 ######WWWWWWWWWWWW#####
  3.3 ######WWWWWWWWWWWW#####
  3.5
```
legend: a=brug(rug), b=hbench(bench), c=bbed(bed), d=bns1(nightstand), e=bns2(nightstand), f=blamp1(tableLamp), g=blamp2(tableLamp), h=bdresser(dresser), i=bbench(bench), j=bplant(plantPot), k=mbed(bed), l=mns1(nightstand), m=mlamp1(tableLamp)

### Primary Suite (level main) — map x 12.01..16.14, z -6.55..-1.60; column ticks at whole metres (last digit of x shown)
```
      2    3    4    5    6
      |    |    |    |    |
 -6.5
 -6.3  ########WWWWWWW####
 -6.1  ########WWWWWWW####
 -5.9  ##ll.....kkkkkkkk##
 -5.7  DDll.....kkkkkkkk##
 -5.5  DD...............##
 -5.3  DD...............##
 -5.1  DD.aaaaaaaaaaaaaa##
 -4.9  DD.aaaaaaaaaaaaaa##
 -4.7  DD.aaagggggggggaaWW
 -4.5  DD.aaagggggggggaaWW
 -4.3  DD.aaagggggggggaaWW
 -4.1  DD.aaagggggggggaaWW
 -3.9  ##.aaagggggggggaaWW
 -3.7  ##.aaagggggggggaaWW
 -3.5 ###.aaagggggggggaaWW
 -3.3 ###.aaagggggggggaaWW
 -3.1  DD.aaagggggggggaa##
 -2.9  DD....ggggggggg..##
 -2.7  DD....ggggggggg..##
 -2.5  DD....ggggggggghh##
 -2.3  ##....gggggggggih##
 -2.1 ####################
 -1.9  ##cecbbbbbbbbbfd ##
 -1.7  ##cccbbbbbbbbbdd ##
```
legend: a=mrug(rug), b=bbed(bed), c=bns1(nightstand), d=bns2(nightstand), e=blamp1(tableLamp), f=blamp2(tableLamp), g=mbed(bed), h=mns1(nightstand), i=mlamp1(tableLamp), j=mlamp2(tableLamp), k=mdresser(dresser), l=mplant(plantPot)

## Furniture now (world footprint corners and height)
- gshelves shelving at (0.34, 0.00) rot 90 p {"len":1.4} → footprint (0.17, 0.70) (0.17, -0.70) (0.51, -0.70) (0.51, 0.70), height 2.24
- krun kitchenRun at (3.83, -0.97) rot 90 p {"len":4.5,"sinkAt":1.2,"rangeAt":-0.8,"uppers":"cabinets"} → footprint (3.50, 1.28) (3.50, -3.22) (4.16, -3.22) (4.16, 1.28), height 2.30
- kisl island at (5.35, -0.75) rot 90 p {"len":2.4,"seats":3} → footprint (4.81, 0.45) (4.81, -1.95) (5.87, -1.95) (5.87, 0.45), height 0.91
- ks1 barStool at (6.27, -1.15) rot -90 → footprint (6.44, -1.32) (6.44, -0.98) (6.10, -0.98) (6.10, -1.32), height 0.65
- ks2 barStool at (6.27, -0.75) rot -90 → footprint (6.44, -0.92) (6.44, -0.58) (6.10, -0.58) (6.10, -0.92), height 0.65
- ks3 barStool at (6.27, -0.35) rot -90 → footprint (6.44, -0.52) (6.44, -0.18) (6.10, -0.18) (6.10, -0.52), height 0.65
- kpend1 pendant at (5.35, -1.15) rot 0 y ceiling p {"style":"cone","drop":1.5} → footprint (5.15, -1.35) (5.55, -1.35) (5.55, -0.95) (5.15, -0.95), height 1.73
- kpend2 pendant at (5.35, -0.35) rot 0 y ceiling p {"style":"cone","drop":1.5} → footprint (5.15, -0.55) (5.55, -0.55) (5.55, -0.15) (5.15, -0.15), height 1.73
- dc1 diningChair at (5.66, 2.33) rot 180 → footprint (5.88, 2.61) (5.44, 2.61) (5.44, 2.12) (5.88, 2.12), height 0.78
- dc2 diningChair at (5.66, 1.21) rot 0 → footprint (5.44, 0.93) (5.88, 0.93) (5.88, 1.42) (5.44, 1.42), height 0.78
- dc3 diningChair at (4.96, 2.33) rot 180 → footprint (5.18, 2.61) (4.74, 2.61) (4.74, 2.12) (5.18, 2.12), height 0.78
- dc4 diningChair at (4.96, 1.21) rot 0 → footprint (4.74, 0.93) (5.18, 0.93) (5.18, 1.42) (4.74, 1.42), height 0.78
- dpend pendant at (5.31, 1.77) rot 0 y ceiling p {"style":"globe","drop":1.55,"dia":0.4} → footprint (5.11, 1.57) (5.51, 1.57) (5.51, 1.97) (5.11, 1.97), height 1.95
- lrug rug at (8.00, 1.00) rot 90 p {"len":3,"wid":2.3} → footprint (6.85, 2.50) (6.85, -0.50) (9.15, -0.50) (9.15, 2.50), height 0.01
- lsofa sofa at (7.23, 1.85) rot 180 p {"style":"track","len":2.25,"seats":2,"arm":"slope","fabricFinish":"linen"} → footprint (8.36, 2.34) (6.11, 2.34) (6.11, 1.36) (8.36, 1.36), height 0.84
- lct coffeeTable at (8.13, 0.88) rot 90 p {"style":"plinth","shape":"round","material":"walnut","len":0.78,"wid":0.78} → footprint (7.74, 1.27) (7.74, 0.49) (8.52, 0.49) (8.52, 1.27), height 0.36
- llounge model:lounge_chair at (7.55, -0.39) rot 12 → footprint (7.04, -0.74) (7.87, -0.92) (8.06, -0.04) (7.23, 0.14), height 0.88
- lfire fireplace at (9.70, 1.00) rot -90 p {"len":2,"h":2.7} → footprint (9.89, 0.00) (9.89, 2.00) (9.30, 2.00) (9.30, 0.00), height 2.70
- lart art at (9.86, 2.48) rot -90 y 1.58 p {"w":0.86,"h":0.81,"seed":5} → footprint (9.86, 2.06) (9.86, 2.90) (9.84, 2.90) (9.84, 2.06), height 0.81
- flamp floorLamp at (6.56, 2.76) rot 0 → footprint (6.37, 2.57) (6.75, 2.57) (6.75, 2.95) (6.37, 2.95), height 1.60
- lplant plantPot at (9.58, -0.47) rot -90 p {"h":1.6} → footprint (9.88, -0.74) (9.88, -0.27) (9.36, -0.27) (9.36, -0.74), height 1.36
- dtable2 diningTable at (5.31, 1.77) rot 180 p {"len":1.4,"wid":0.9} → footprint (6.01, 2.22) (4.61, 2.22) (4.61, 1.32) (6.01, 1.32), height 0.75
- hdesk desk at (10.72, 1.55) rot 180 → footprint (11.37, 2.39) (10.07, 2.39) (10.07, 1.25) (11.37, 1.25), height 1.13
- hchair diningChair at (10.23, 2.75) rot 180 → footprint (10.45, 3.03) (10.01, 3.03) (10.01, 2.54) (10.45, 2.54), height 0.78
- hbench bench at (11.49, -1.31) rot -90 → footprint (11.68, -1.95) (11.68, -0.68) (11.30, -0.68) (11.30, -1.95), height 0.45
- hplant plantPot at (11.12, -2.96) rot 0 p {"h":1.4} → footprint (10.88, -3.23) (11.30, -3.23) (11.30, -2.74) (10.88, -2.74), height 1.20
- bbed bed at (14.07, -0.31) rot 0 p {"size":"queen"} → footprint (13.19, -1.93) (14.95, -1.93) (14.95, 0.77) (13.19, 0.77), height 1.16
- bns1 nightstand at (12.90, -1.73) rot 0 p {"w":0.45} → footprint (12.67, -1.94) (13.12, -1.94) (13.12, -1.53) (12.67, -1.53), height 0.52
- bns2 nightstand at (15.20, -1.73) rot 0 p {"w":0.45} → footprint (14.97, -1.94) (15.42, -1.94) (15.42, -1.53) (14.97, -1.53), height 0.52
- blamp1 tableLamp at (12.90, -1.77) rot 0 y 0.97 → footprint (12.79, -1.88) (13.00, -1.88) (13.00, -1.67) (12.79, -1.67), height 0.55
- blamp2 tableLamp at (15.20, -1.77) rot 0 y 0.97 → footprint (15.09, -1.88) (15.30, -1.88) (15.30, -1.67) (15.09, -1.67), height 0.55
- bdresser dresser at (12.06, 2.26) rot 90 → footprint (11.82, 3.01) (11.82, 1.51) (12.30, 1.51) (12.30, 3.01), height 0.78
- brug rug at (14.07, -0.03) rot 0 p {"len":2.65,"wid":2} → footprint (12.74, -1.03) (15.40, -1.03) (15.40, 0.97) (12.74, 0.97), height 0.01
- bbench bench at (14.07, 0.99) rot 0 → footprint (13.44, 0.79) (14.70, 0.79) (14.70, 1.18) (13.44, 1.18), height 0.45
- bart art at (14.07, -1.93) rot 0 y 1.81 p {"w":1.4,"h":0.7,"seed":3} → footprint (13.62, -1.94) (14.52, -1.94) (14.52, -1.91) (13.62, -1.91), height 0.70
- bplant plantPot at (15.32, 2.75) rot 180 p {"h":1.5} → footprint (15.57, 3.04) (15.12, 3.04) (15.12, 2.53) (15.57, 2.53), height 1.28
- mbed bed at (14.30, -3.69) rot 180 p {"size":"queen"} → footprint (15.17, -2.07) (13.42, -2.07) (13.42, -4.77) (15.17, -4.77), height 1.16
- mns1 nightstand at (15.41, -2.26) rot 180 p {"w":0.36} → footprint (15.59, -2.06) (15.22, -2.06) (15.22, -2.47) (15.59, -2.47), height 0.52
- mlamp1 tableLamp at (15.41, -2.26) rot 0 y 0.97 → footprint (15.30, -2.37) (15.51, -2.37) (15.51, -2.16) (15.30, -2.16), height 0.55
- mlamp2 tableLamp at (14.80, -5.74) rot 0 y 1.23 → footprint (14.69, -5.85) (14.90, -5.85) (14.90, -5.64) (14.69, -5.64), height 0.55
- mdresser dresser at (14.80, -5.74) rot 0 → footprint (14.05, -5.98) (15.55, -5.98) (15.55, -5.50) (14.05, -5.50), height 0.78
- mrug rug at (14.20, -4.04) rot 180 p {"len":2.65,"wid":2.15} → footprint (15.52, -2.97) (12.87, -2.97) (12.87, -5.12) (15.52, -5.12), height 0.01
- mart art at (14.30, -2.06) rot 180 y 1.81 p {"w":1.5,"h":0.7,"seed":8} → footprint (14.75, -2.06) (13.84, -2.06) (13.84, -2.09) (14.75, -2.09), height 0.70
- bvan vanity at (8.50, -2.78) rot 90 p {"len":0.9,"depth":0.45,"sinks":1} → footprint (8.26, -2.33) (8.26, -3.23) (8.72, -3.23) (8.72, -2.33), height 1.64
- btoilet toilet at (9.54, -1.98) rot -90 → footprint (9.89, -2.17) (9.89, -1.79) (9.23, -1.79) (9.23, -2.17), height 0.75
- bshower shower at (9.07, -1.32) rot 180 p {"w":1.6,"d":0.9} → footprint (9.88, -0.88) (8.27, -0.88) (8.27, -1.78) (9.88, -1.78), height 2.13
- dsofa outdoorSofa at (9.00, -6.15) rot 0 p {"len":2.1} → footprint (7.95, -6.58) (10.05, -6.58) (10.05, -5.72) (7.95, -5.72), height 0.88
- dchair1 outdoorChair at (8.30, -5.05) rot 90 → footprint (7.87, -4.62) (7.87, -5.48) (8.73, -5.48) (8.73, -4.62), height 0.88
- dchair2 outdoorChair at (10.45, -5.05) rot -90 → footprint (10.88, -5.48) (10.88, -4.62) (10.02, -4.62) (10.02, -5.48), height 0.88
- durn planterUrn at (6.85, -6.35) rot 0 p {"h":0.8,"seed":4} → footprint (6.24, -6.96) (7.49, -6.96) (7.49, -5.72) (6.24, -5.72), height 1.75
- dpot plantPot at (11.50, -6.40) rot 0 p {"h":1.1} → footprint (11.28, -6.64) (11.65, -6.64) (11.65, -6.20) (11.28, -6.20), height 0.95
- dlow lowPlanter at (6.40, -4.30) rot 0 → footprint (6.10, -4.60) (6.70, -4.60) (6.70, -4.00) (6.10, -4.00), height 0.57
- furn1 planterUrn at (7.70, 4.00) rot 0 p {"h":0.75,"seed":2} → footprint (7.03, 3.34) (8.30, 3.34) (8.30, 4.68) (7.03, 4.68), height 1.72
- fpot1 plantPot at (10.15, 4.00) rot 0 p {"h":1.2} → footprint (9.92, 3.75) (10.31, 3.75) (10.31, 4.21) (9.92, 4.21), height 1.03
- fac model:aircon at (-1.05, -0.90) rot 90 → footprint (-1.27, -0.02) (-1.27, -1.81) (-0.89, -1.81) (-0.89, -0.02), height 0.92
- mplant plantPot at (12.80, -5.75) rot 0 p {"h":1.1} → footprint (12.58, -5.98) (12.95, -5.98) (12.95, -5.54) (12.58, -5.54), height 0.95

## Lint violations now (0)
