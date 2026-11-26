# Layout brief: LA Rebuild (la-rebuild)

World plan coordinates in metres (x → east/right, z → south/front). Heights are absolute unless stated.

## Level 'main' (Main level), floor at y = 0.45, flat ceiling 2.80 m above the floor

### Rooms
- garage "Garage" (garage): x 0.00..3.40, z -3.40..3.20; polygon (0.00, 3.20) (3.40, 3.20) (3.40, -3.40) (0.00, -3.40)
- great "Great Room" (living, vaulted): x 3.40..9.95, z -3.40..3.20; polygon (3.40, 3.20) (8.25, 3.20) (9.65, 3.20) (9.95, 3.20) (9.95, -0.81) (8.55, -0.81) (8.55, -3.40) (3.40, -3.40)
- hall "Hall + Dining Nook" (hall): x 9.95..12.41, z -3.40..3.20; polygon (9.95, 3.20) (11.75, 3.20) (11.75, -0.81) (12.41, -0.81) (12.41, -3.40) (9.95, -3.40)
- bath "Bath" (bath): x 8.55..9.95, z -3.40..-0.81; polygon (8.55, -0.81) (9.95, -0.81) (9.95, -3.40) (8.55, -3.40)
- bedroom "Bedroom" (bed): x 11.75..15.74, z -2.00..3.20; polygon (11.75, 3.20) (15.74, 3.20) (15.74, -2.00) (11.75, -2.00)
- master "Master Bedroom" (bed): x 12.41..15.74, z -6.15..-2.00; polygon (12.41, -2.00) (15.74, -2.00) (15.74, -6.15) (12.41, -6.15)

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
- w-back-bath: bj (9.95, -3.40) → be (8.55, -3.40), length 1.40, thickness 0.32, exterior
  - window bath-win: centre (9.25, -3.40), spans (9.60, -3.40)–(8.90, -3.40), sill 1.60, head 2.25 above floor
- w-back-living: be (8.55, -3.40) → gb (3.40, -3.40), length 5.15, thickness 0.32, exterior
  - slider deck-slider: centre (7.00, -3.40), spans (8.00, -3.40)–(6.00, -3.40), sill 0.00, head 2.25 above floor
- w-back-garage: gb (3.40, -3.40) → bl (0.00, -3.40), length 3.40, thickness 0.32, exterior
  - window gar-back-win: centre (1.70, -3.40), spans (2.15, -3.40)–(1.25, -3.40), sill 1.80, head 2.40 above floor
- w-west-garage: bl (0.00, -3.40) → fl (0.00, 3.20), length 6.60, thickness 0.32, exterior
  - window gar-west-win: centre (0.00, 1.20), spans (0.00, 0.75)–(0.00, 1.65), sill 1.70, head 2.40 above floor
- i-garage: gf (3.40, 3.20) → gb (3.40, -3.40), length 6.60, thickness 0.20, exterior
  - door man-door: centre (3.40, 2.00), spans (3.40, 2.45)–(3.40, 1.55), sill 0.00, head 2.10 above floor
- i-hall-w: fh (9.95, 3.20) → hj1 (9.95, -0.81), length 4.01, thickness 0.12
- i-bath-n: bw (8.55, -0.81) → hj1 (9.95, -0.81), length 1.40, thickness 0.12
- i-bath-e: hj1 (9.95, -0.81) → bj (9.95, -3.40), length 2.59, thickness 0.12
  - door d-bath: centre (9.95, -1.36), spans (9.95, -0.96)–(9.95, -1.76), sill 0.00, head 2.10 above floor
- i-bath-w: bw (8.55, -0.81) → be (8.55, -3.40), length 2.59, thickness 0.12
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
 -3.1  ##aaa.....................#  uuuu#qq
 -2.9  ##aaa.....................#  uuuu#qq
 -2.7  ##aaa.....................#  uuuu#qq
 -2.5  ##aaa.....................#      #qq
 -2.3  ##aaa.....................#   ttt#qq
 -2.1  ##aaa.....................#      #qq
 -1.9  ##aaa...bbbbb.............#      #  
 -1.7  ##aaa...bbbbb.............#      D  
 -1.5  ##aaa...bbbbb.............#      D  
 -1.3  ##aaa...bbbbb.cc........oo#ssssssD  
 -1.1  ##aaa...bbbbb.cc........oo#ssssssD  
 -0.9  ##aaa...bbbbb.dd........oo########  
 -0.7  ##aaa...bbbbb.dd.................#  
 -0.5  ##aaa...bbbbb.ee.................#  
 -0.3  ##aaa...bbbbb.ee.................#  
 -0.1  ##aaa...bbbbb.......jjjjjjjjjj...#  
  0.1  ##aaa...bbbbb....kkkkkjjjjjjjj.mm#  
  0.3  ##aaa...bbbbb....kkkkkjjjjjjjj.mm#  
  0.5  ##aaa............kkkkkjjjjjjjj.mm#  
  0.7  ##aaa............kkkkkjjjjjjjj.mm#  
  0.9  ##aaa............kkkkkjjllljjj.mm#  
  1.1  ##aaa....ii.gg...kkkkkjjllljjj.mm#  
  1.3  ##.......ii.gg...kkkkkjjllljjj.mm#  
  1.5  ##......ppppppp..kkkkkjjllljjj.mm#  
  1.7  DD......ppppppp..kkkkkjjllljjj.mm#  
  1.9  DD......ppppppp..kkkkkjjllljjj.mm#  
  2.1  DD......ppppppp..kkkkkjjjjjjjj...#  
  2.3  DD.......hh.ff...kkkkk...........#  
  2.5  ##.......hh.ff...kkkkk...........#rr
  2.7  ##..............nn...............#rr
  2.9  ##..............nn...............#  
  3.1 #####WWWWWW#WWWWWW#WWWWWW##DDDDD#####
  3.3 #####WWWWWW#WWWWWW#WWWWWW##DDDDD#####
  3.5                     vvvvvvv          
```
legend: a=krun(kitchenRun), b=kisl(island), c=ks1(barStool), d=ks2(barStool), e=ks3(barStool), f=dc1(diningChair), g=dc2(diningChair), h=dc3(diningChair), i=dc4(diningChair), j=lrug(rug), k=lsofa(sofa), l=lct(coffeeTable), m=lfire(fireplace), n=flamp(floorLamp), o=lplant(plantPot), p=dtable2(diningTable), q=hdesk(desk), r=hplant(plantPot), s=bvan(vanity), t=btoilet(toilet), u=bshower(shower), v=furn1(planterUrn)

### Hall + Dining Nook (level main) — map x 9.55..12.81, z -3.80..3.60; column ticks at whole metres (last digit of x shown)
```
        0    1    2    
        |    |    |    
 -3.7              ##  
 -3.5 ######WWWWW####  
 -3.3 ######WWWWW####  
 -3.1 l##bbbbbb....DD  
 -2.9 l##bbccbb....DD  
 -2.7 l##bbccbb....DD  
 -2.5  ##bbbbbb....DD  
 -2.3 k##bbbbbb....##  
 -2.1  ##bbbbbb..######
 -1.9  ##........#.## f
 -1.7  DD........#.## g
 -1.5  DD........#.##  
 -1.3 jDD........#.##  
 -1.1 jDD........#.##  
 -0.9 ###........#### i
 -0.7  ##........# ## i
 -0.5  ##........#    i
 -0.3  ##........#    i
 -0.1  ##........D    i
  0.1 a##........D    i
  0.3 a##........D    i
  0.5 a##........D    i
  0.7 a##........#    i
  0.9 a##........#    i
  1.1 a##........#     
  1.3 a##.....dd.#     
  1.5 a##.....dd.#     
  1.7 a##.....dd.#hh   
  1.9 a##.....dd.#hh   
  2.1  ##.....dd.#hh   
  2.3  ##.....dd.#hh   
  2.5  ##e....dd.#hh   
  2.7  ##e.......#hh   
  2.9  ##........#hh   
  3.1 #####WWW#######WW
  3.3 #####WWW#######WW
  3.5                  
```
legend: a=lfire(fireplace), b=hdesk(desk), c=hchair(diningChair), d=hbench(bench), e=hplant(plantPot), f=bns1(nightstand), g=blamp1(tableLamp), h=bdresser(dresser), i=brug(rug), j=bvan(vanity), k=btoilet(toilet), l=bshower(shower)

### Bath (level main) — map x 8.15..10.35, z -3.80..-0.41; column ticks at whole metres (last digit of x shown)
```
          9    0 
          |    | 
 -3.7            
 -3.5 ####WWW####
 -3.3 ####WWW####
 -3.1  ##.eeee# b
 -2.9  ##.eeee# b
 -2.7  ##.eeee# b
 -2.5  ##.....# b
 -2.3  ##..ddd# b
 -2.1  ##.....# b
 -1.9  ##.....#  
 -1.7  ##.....D  
 -1.5  ##.....D  
 -1.3 a##cccccD  
 -1.1 a##cccccD  
 -0.9 a########  
 -0.7         #  
 -0.5         #  
```
legend: a=lplant(plantPot), b=hdesk(desk), c=bvan(vanity), d=btoilet(toilet), e=bshower(shower)

### Bedroom (level main) — map x 11.35..16.14, z -2.40..3.60; column ticks at whole metres (last digit of x shown)
```
         2    3    4    5    6
         |    |    |    |    |
 -2.3     ##    kkkkkkkkklm## 
 -2.1  ###################### 
 -1.9  ##.##.ccbbbbbbbbbdd.## 
 -1.7  ##.##.ecbbbbbbbbbdf.## 
 -1.5  ##.##...bbbbbbbbb...## 
 -1.3  ##.##...bbbbbbbbb...## 
 -1.1  ##.##...bbbbbbbbb...## 
 -0.9  #####.hhhhhhhhhhhhh.## 
 -0.7  ##.##.hhhhhhhhhhhhh.## 
 -0.5  ##....hhhhhhhhhhhhh.## 
 -0.3  ##....hhhhhhhhhhhhh.## 
 -0.1  DD....hhhhhhhhhhhhh.## 
  0.1  DD....hhhhhhhhhhhhh.## 
  0.3  DD....hhhhhhhhhhhhh.WW 
  0.5  DD....hhhhhhhhhhhhh.WW 
  0.7  ##....hhhhhhhhhhhhh.WW 
  0.9  ##....hhhiiiiiiihhh.WW 
  1.1  ##.......iiiiiii....WW 
  1.3 a##..................WW 
  1.5 a##..................## 
  1.7 a##gg................## 
  1.9 a##gg................## 
  2.1 a##gg................## 
  2.3 a##gg................## 
  2.5 a##gg................## 
  2.7  ##gg..............jj## 
  2.9  ##gg..............jj## 
  3.1 ######WWWWWWWWWWWW##### 
  3.3 ######WWWWWWWWWWWW##### 
  3.5                         
```
legend: a=hbench(bench), b=bbed(bed), c=bns1(nightstand), d=bns2(nightstand), e=blamp1(tableLamp), f=blamp2(tableLamp), g=bdresser(dresser), h=brug(rug), i=bbench(bench), j=bplant(plantPot), k=mbed(bed), l=mns1(nightstand), m=mlamp1(tableLamp)

### Master Bedroom (level main) — map x 12.01..16.14, z -6.55..-1.60; column ticks at whole metres (last digit of x shown)
```
      2    3    4    5    6
      |    |    |    |    |
 -6.5                      
 -6.3  ########WWWWWWW#### 
 -6.1  ########WWWWWWW#### 
 -5.9  ##.......jjjjjjjj## 
 -5.7  DD.......jjjjjjjj## 
 -5.5  DD...............## 
 -5.3  DD....kkkkkkkkkkk## 
 -5.1  DD....kkkkkkkkkll## 
 -4.9  DD....kkkkkkkkkkk## 
 -4.7  DD....kkkkkkkkkkkWW 
 -4.5  DD....kkkkkkkkkkkWW 
 -4.3  DD....kkkkkkkkkkkWW 
 -4.1  DD....kkkkkkkkkkkWW 
 -3.9  ##....kkkkkkkkkkkWW 
 -3.7  ##....kkkkkkkkkkkWW 
 -3.5 ###....kkkkkkkkkkkWW 
 -3.3 ###....kkkkkkkkkkkWW 
 -3.1  DD....kkkkkkkkkkk## 
 -2.9  DD....fffffffff..## 
 -2.7  DD....fffffffff..## 
 -2.5  DD....fffffffffgg## 
 -2.3  ##....fffffffffhg## 
 -2.1 #################### 
 -1.9  ##bdbaaaaaaaaaec ## 
 -1.7  ##bbbaaaaaaaaacc ## 
```
legend: a=bbed(bed), b=bns1(nightstand), c=bns2(nightstand), d=blamp1(tableLamp), e=blamp2(tableLamp), f=mbed(bed), g=mns1(nightstand), h=mlamp1(tableLamp), i=mlamp2(tableLamp), j=mdresser(dresser), k=mrug(rug), l=mplant(plantPot)

## Furniture now (world footprint corners and height)
- gshelves shelving at (0.34, 0.00) rot 90 p {"len":1.4} → footprint (0.17, 0.70) (0.17, -0.70) (0.51, -0.70) (0.51, 0.70), height 2.24
- krun kitchenRun at (3.83, -0.97) rot 90 p {"len":4.5,"sinkAt":1.2,"rangeAt":-0.8,"uppers":"cabinets"} → footprint (3.50, 1.28) (3.50, -3.22) (4.16, -3.22) (4.16, 1.28), height 2.30
- kisl island at (5.35, -0.75) rot 90 p {"len":2.4,"seats":3} → footprint (4.81, 0.45) (4.81, -1.95) (5.87, -1.95) (5.87, 0.45), height 0.91
- ks1 barStool at (6.27, -1.15) rot -90 → footprint (6.44, -1.32) (6.44, -0.98) (6.10, -0.98) (6.10, -1.32), height 0.65
- ks2 barStool at (6.27, -0.75) rot -90 → footprint (6.44, -0.92) (6.44, -0.58) (6.10, -0.58) (6.10, -0.92), height 0.65
- ks3 barStool at (6.27, -0.35) rot -90 → footprint (6.44, -0.52) (6.44, -0.18) (6.10, -0.18) (6.10, -0.52), height 0.65
- kpend1 pendant at (5.35, -1.15) rot 0 y ceiling p {"style":"cone","drop":1.5} → footprint (5.15, -1.35) (5.55, -1.35) (5.55, -0.95) (5.15, -0.95), height 1.73
- kpend2 pendant at (5.35, -0.35) rot 0 y ceiling p {"style":"cone","drop":1.5} → footprint (5.15, -0.55) (5.55, -0.55) (5.55, -0.15) (5.15, -0.15), height 1.73
- dc1 diningChair at (5.84, 2.33) rot 180 → footprint (6.06, 2.61) (5.62, 2.61) (5.62, 2.12) (6.06, 2.12), height 0.78
- dc2 diningChair at (5.84, 1.21) rot 0 → footprint (5.62, 0.93) (6.06, 0.93) (6.06, 1.42) (5.62, 1.42), height 0.78
- dc3 diningChair at (5.14, 2.33) rot 180 → footprint (5.36, 2.61) (4.92, 2.61) (4.92, 2.12) (5.36, 2.12), height 0.78
- dc4 diningChair at (5.14, 1.21) rot 0 → footprint (4.92, 0.93) (5.36, 0.93) (5.36, 1.42) (4.92, 1.42), height 0.78
- dpend pendant at (5.49, 1.77) rot 0 y ceiling p {"style":"globe","drop":1.55,"dia":0.4} → footprint (5.29, 1.57) (5.69, 1.57) (5.69, 1.97) (5.29, 1.97), height 1.95
- lrug rug at (8.21, 0.98) rot 90 p {"len":2.4,"wid":2} → footprint (7.21, 2.18) (7.21, -0.22) (9.21, -0.22) (9.21, 2.18), height 0.01
- lsofa sofa at (7.03, 1.33) rot 90 p {"len":2.6} → footprint (6.54, 2.63) (6.54, 0.03) (7.52, 0.03) (7.52, 2.63), height 0.84
- lct coffeeTable at (8.35, 1.33) rot 90 → footprint (8.00, 1.96) (8.00, 0.71) (8.70, 0.71) (8.70, 1.96), height 0.42
- llounge model:lounge_chair at (7.92, -0.29) rot 15
- lfire fireplace at (9.70, 1.00) rot -90 p {"len":2,"h":2.7} → footprint (9.89, 0.00) (9.89, 2.00) (9.30, 2.00) (9.30, 0.00), height 2.70
- lart art at (8.49, -1.99) rot -90 y 1.50 p {"w":1.2,"h":0.9,"seed":5} → footprint (8.48, -2.59) (8.48, -1.39) (8.46, -1.39) (8.46, -2.59), height 0.90
- flamp floorLamp at (6.59, 2.87) rot 90 → footprint (6.40, 3.06) (6.40, 2.68) (6.78, 2.68) (6.78, 3.06), height 1.60
- lplant plantPot at (8.18, -1.05) rot -90 p {"h":1.6} → footprint (8.48, -1.32) (8.48, -0.85) (7.96, -0.85) (7.96, -1.32), height 1.36
- dtable2 diningTable at (5.49, 1.77) rot 180 p {"len":1.4,"wid":0.9} → footprint (6.19, 2.22) (4.79, 2.22) (4.79, 1.32) (6.19, 1.32), height 0.75
- hdesk desk at (10.70, -2.30) rot 0 → footprint (10.05, -3.14) (11.35, -3.14) (11.35, -2.00) (10.05, -2.00), height 1.13
- hchair diningChair at (10.70, -2.72) rot 0 → footprint (10.48, -3.00) (10.92, -3.00) (10.92, -2.51) (10.48, -2.51), height 0.78
- hbench bench at (11.40, 1.90) rot -90 → footprint (11.59, 1.27) (11.59, 2.53) (11.21, 2.53) (11.21, 1.27), height 0.45
- hplant plantPot at (10.25, 2.65) rot 0 p {"h":1.4} → footprint (10.01, 2.37) (10.43, 2.37) (10.43, 2.87) (10.01, 2.87), height 1.20
- bbed bed at (14.07, -0.31) rot 0 p {"size":"queen"} → footprint (13.19, -1.93) (14.95, -1.93) (14.95, 0.77) (13.19, 0.77), height 1.16
- bns1 nightstand at (12.90, -1.73) rot 0 p {"w":0.45} → footprint (12.67, -1.94) (13.12, -1.94) (13.12, -1.53) (12.67, -1.53), height 0.52
- bns2 nightstand at (15.20, -1.73) rot 0 p {"w":0.45} → footprint (14.97, -1.94) (15.42, -1.94) (15.42, -1.53) (14.97, -1.53), height 0.52
- blamp1 tableLamp at (12.90, -1.77) rot 0 y 0.97 → footprint (12.79, -1.88) (13.00, -1.88) (13.00, -1.67) (12.79, -1.67), height 0.55
- blamp2 tableLamp at (15.20, -1.77) rot 0 y 0.97 → footprint (15.09, -1.88) (15.30, -1.88) (15.30, -1.67) (15.09, -1.67), height 0.55
- bdresser dresser at (12.06, 2.26) rot 90 → footprint (11.82, 3.01) (11.82, 1.51) (12.30, 1.51) (12.30, 3.01), height 0.78
- brug rug at (14.07, -0.03) rot 0 p {"len":2.65,"wid":2} → footprint (12.74, -1.03) (15.40, -1.03) (15.40, 0.97) (12.74, 0.97), height 0.01
- bbench bench at (14.07, 0.99) rot 0 → footprint (13.44, 0.79) (14.70, 0.79) (14.70, 1.18) (13.44, 1.18), height 0.45
- bart art at (14.07, -1.93) rot 0 y 1.81 p {"w":1.4,"h":0.7,"seed":3} → footprint (13.37, -1.93) (14.77, -1.93) (14.77, -1.91) (13.37, -1.91), height 0.70
- bplant plantPot at (15.32, 2.75) rot 180 p {"h":1.5} → footprint (15.57, 3.04) (15.12, 3.04) (15.12, 2.53) (15.57, 2.53), height 1.28
- mbed bed at (14.33, -3.69) rot 180 p {"size":"queen"} → footprint (15.20, -2.07) (13.45, -2.07) (13.45, -4.77) (15.20, -4.77), height 1.16
- mns1 nightstand at (15.41, -2.26) rot 180 p {"w":0.36} → footprint (15.59, -2.06) (15.22, -2.06) (15.22, -2.47) (15.59, -2.47), height 0.52
- mlamp1 tableLamp at (15.41, -2.26) rot 0 y 0.97 → footprint (15.30, -2.37) (15.51, -2.37) (15.51, -2.16) (15.30, -2.16), height 0.55
- mlamp2 tableLamp at (14.81, -5.74) rot 0 y 1.23 → footprint (14.71, -5.85) (14.91, -5.85) (14.91, -5.64) (14.71, -5.64), height 0.55
- mdresser dresser at (14.81, -5.74) rot 0 → footprint (14.06, -5.98) (15.56, -5.98) (15.56, -5.50) (14.06, -5.50), height 0.78
- mrug rug at (14.53, -4.17) rot 180 p {"len":2.15,"wid":2.4} → footprint (15.60, -2.96) (13.45, -2.96) (13.45, -5.37) (15.60, -5.37), height 0.01
- mart art at (14.33, -2.06) rot 180 y 1.81 p {"w":1.5,"h":0.7,"seed":8} → footprint (15.08, -2.07) (13.58, -2.07) (13.58, -2.09) (15.08, -2.09), height 0.70
- bvan vanity at (9.25, -1.05) rot 180 p {"len":1.2,"sinks":1} → footprint (9.85, -0.78) (8.65, -0.78) (8.65, -1.31) (9.85, -1.31), height 1.63
- btoilet toilet at (9.50, -2.30) rot -90 → footprint (9.85, -2.49) (9.85, -2.11) (9.19, -2.11) (9.19, -2.49), height 0.95
- bshower shower at (9.35, -2.95) rot 180 p {"w":0.9,"d":0.9} → footprint (9.80, -2.50) (8.90, -2.50) (8.90, -3.41) (9.80, -3.41), height 2.13
- dsofa outdoorSofa at (9.00, -6.15) rot 0 p {"len":2.1} → footprint (7.95, -6.58) (10.05, -6.58) (10.05, -5.72) (7.95, -5.72), height 0.88
- dchair1 outdoorChair at (8.30, -5.05) rot 90 → footprint (7.87, -4.62) (7.87, -5.48) (8.73, -5.48) (8.73, -4.62), height 0.88
- dchair2 outdoorChair at (10.45, -5.05) rot -90 → footprint (10.88, -5.48) (10.88, -4.62) (10.02, -4.62) (10.02, -5.48), height 0.88
- durn planterUrn at (6.85, -6.35) rot 0 p {"h":0.8,"seed":4} → footprint (6.24, -6.96) (7.49, -6.96) (7.49, -5.72) (6.24, -5.72), height 1.75
- dpot plantPot at (11.50, -6.40) rot 0 p {"h":1.1} → footprint (11.28, -6.64) (11.65, -6.64) (11.65, -6.20) (11.28, -6.20), height 0.95
- dlow lowPlanter at (6.40, -4.30) rot 0 → footprint (6.10, -4.60) (6.70, -4.60) (6.70, -4.00) (6.10, -4.00), height 0.57
- furn1 planterUrn at (7.70, 4.00) rot 0 p {"h":0.75,"seed":2} → footprint (7.03, 3.34) (8.30, 3.34) (8.30, 4.68) (7.03, 4.68), height 1.72
- fpot1 plantPot at (10.15, 4.00) rot 0 p {"h":1.2} → footprint (9.92, 3.75) (10.31, 3.75) (10.31, 4.21) (9.92, 4.21), height 1.03
- fac model:aircon at (-1.05, -0.90) rot 90
- mplant plantPot at (15.34, -5.00) rot -90 p {"h":1.1} → footprint (15.57, -5.22) (15.57, -4.85) (15.13, -4.85) (15.13, -5.22), height 0.95

## Lint violations now (5)
- [in-wall] bshower (shower at 9.35, -2.95) sticks into wall 'w-back-bath'; move it fully inside the room
- [blocks-window] bshower (shower at 9.35, -2.95) (top 2.13 m above the floor) stands against window 'bath-win' (sill 1.60 m) on wall 'w-back-bath'; move it to a solid stretch of wall
- [blocks-door] bvan (vanity at 9.25, -1.15) stands in the 0.60 m clearance of door 'd-bath' on wall 'i-bath-e' (opening centre at 9.95, -1.36, 0.80 m wide); move it away from the doorway
- [circulation] door 'd-bath' on wall 'i-bath-e' cannot be walked to from the Bath side; clear a path (keep ~0.6 m free walkways)
- [circulation] bshower (shower at 9.35, -2.95): its front (local +z side, rot 180°) cannot be reached; leave ≥ 0.6 m of open floor in front of it, connected to the room's door
