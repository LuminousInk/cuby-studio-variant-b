# Layout brief: Two-Story Cuby (two-story)

World plan coordinates in metres (x → east/right, z → south/front). Heights are absolute unless stated.

## Level 'ground' (Ground level), floor at y = 0.60, flat ceiling 2.70 m above the floor

### Rooms
- living "Living + Dining" (living): x -3.05..3.05, z -4.50..3.50; polygon (-3.05, 3.50) (3.05, 3.50) (3.05, -1.80) (-1.75, -1.80) (-1.75, -4.50) (-3.05, -4.50)
- kitchen "Kitchen" (kitchen): x -1.75..3.05, z -6.30..-1.80; polygon (-1.75, -1.80) (3.05, -1.80) (3.05, -6.30) (-1.75, -6.30)
- powder "Powder Room" (bath): x -3.05..-1.75, z -6.30..-4.50; polygon (-3.05, -4.50) (-1.75, -4.50) (-1.75, -6.30) (-3.05, -6.30)

### Walls (centre lines; faces are ± thickness/2) and openings
- w-front-porch: gW_f (-3.05, 3.50) → gP1 (1.00, 3.50), length 4.05, thickness 0.32, exterior
  - door entry: centre (-2.05, 3.50), spans (-2.52, 3.50)–(-1.57, 3.50), sill 0.00, head 2.15 above floor
  - slider front-slider: centre (-0.05, 3.50), spans (-0.95, 3.50)–(0.85, 3.50), sill 0.00, head 2.35 above floor
- w-front-b: gP1 (1.00, 3.50) → gE_f (3.05, 3.50), length 2.05, thickness 0.32, exterior
  - window living-win: centre (2.00, 3.50), spans (1.40, 3.50)–(2.60, 3.50), sill 0.50, head 2.45 above floor
- w-east-a: gE_f (3.05, 3.50) → kdE (3.05, -1.80), length 5.30, thickness 0.32, exterior
  - window e-win-1: centre (3.05, 0.90), spans (3.05, 1.25)–(3.05, 0.55), sill 0.50, head 2.45 above floor
  - window e-win-2: centre (3.05, -1.30), spans (3.05, -0.95)–(3.05, -1.65), sill 0.50, head 2.45 above floor
- w-east-b: kdE (3.05, -1.80) → gE_b (3.05, -6.30), length 4.50, thickness 0.32, exterior
  - window e-win-3: centre (3.05, -3.00), spans (3.05, -2.65)–(3.05, -3.35), sill 0.95, head 2.35 above floor
  - window e-win-4: centre (3.05, -5.10), spans (3.05, -4.75)–(3.05, -5.45), sill 0.95, head 2.35 above floor
- w-back~a: gE_b (3.05, -6.30) → pwB (-1.75, -6.30), length 4.80, thickness 0.32, exterior
  - window kitchen-win: centre (1.40, -6.30), spans (2.20, -6.30)–(0.60, -6.30), sill 1.05, head 2.25 above floor
- w-back~b: pwB (-1.75, -6.30) → gW_b (-3.05, -6.30), length 1.30, thickness 0.32, exterior
  - window powder-win: centre (-2.55, -6.30), spans (-2.30, -6.30)–(-2.80, -6.30), sill 1.50, head 2.00 above floor
- w-west-a: gW_b (-3.05, -6.30) → pwW (-3.05, -4.50), length 1.80, thickness 0.32, exterior
  - window powder-win-w: centre (-3.05, -5.40), spans (-3.05, -5.65)–(-3.05, -5.15), sill 1.50, head 2.00 above floor
- w-west-b: pwW (-3.05, -4.50) → gW_f (-3.05, 3.50), length 8.00, thickness 0.32, exterior
  - slider side-slider: centre (-3.05, 2.20), spans (-3.05, 1.30)–(-3.05, 3.10), sill 0.00, head 2.30 above floor
- i-pow-n: pwW (-3.05, -4.50) → pwA (-1.75, -4.50), length 1.30, thickness 0.12
  - door d-powder: centre (-2.40, -4.50), spans (-2.77, -4.50)–(-2.02, -4.50), sill 0.00, head 2.05 above floor
- i-pow-e: pwA (-1.75, -4.50) → pwB (-1.75, -6.30), length 1.80, thickness 0.12
- i-kw: kdW (-1.75, -1.80) → pwA (-1.75, -4.50), length 2.70, thickness 0.12
- i-kd: kdW (-1.75, -1.80) → kdE (3.05, -1.80), length 4.80, thickness 0.12
  - opening o-kitchen: centre (0.65, -1.80), spans (-1.45, -1.80)–(2.75, -1.80), sill 0.00, head 2.60 above floor

### Stairs
- main-stair: from (-2.60, 0.90) up to (-2.60, -3.90), width 0.90
## Level 'upper' (Upper level), floor at y = 3.60, flat ceiling 2.60 m above the floor

### Rooms
- primary "Primary Bedroom" (bed): x -3.05..3.05, z 0.40..3.50; polygon (-3.05, 3.50) (3.05, 3.50) (3.05, 0.40) (-3.05, 0.40)
- bath "Bathroom" (bath): x 0.20..3.05, z -1.60..0.40; polygon (0.20, 0.40) (3.05, 0.40) (3.05, -1.60) (0.20, -1.60)
- bed2 "Bedroom 2" (bed): x -3.05..3.05, z -6.30..-1.60; polygon (0.20, -1.60) (3.05, -1.60) (3.05, -6.30) (-3.05, -6.30) (-3.05, -4.90) (0.20, -4.90)
- hall "Landing" (hall): x -3.05..0.20, z -4.90..0.40; polygon (-2.15, 0.40) (0.20, 0.40) (0.20, -4.90) (-3.05, -4.90) (-3.05, -3.90) (-2.15, -3.90)

### Walls (centre lines; faces are ± thickness/2) and openings
- u-front: uW_f (-3.05, 3.50) → uE_f (3.05, 3.50), length 6.10, thickness 0.32, exterior
  - window u-front-grid: centre (0.90, 3.50), spans (-0.40, 3.50)–(2.20, 3.50), sill 0.50, head 2.35 above floor
- u-east-a: uE_f (3.05, 3.50) → pE (3.05, 0.40), length 3.10, thickness 0.32, exterior
  - window clere-1: centre (3.05, 2.50), spans (3.05, 2.95)–(3.05, 2.05), sill 1.90, head 2.35 above floor
  - window clere-2: centre (3.05, 1.30), spans (3.05, 1.75)–(3.05, 0.85), sill 1.90, head 2.35 above floor
- u-east-b: pE (3.05, 0.40) → bE (3.05, -1.60), length 2.00, thickness 0.32, exterior
  - window bath-win: centre (3.05, -0.60), spans (3.05, -0.25)–(3.05, -0.95), sill 1.50, head 2.05 above floor
- u-east-c: bE (3.05, -1.60) → uE_b (3.05, -6.30), length 4.70, thickness 0.32, exterior
  - window bed2-win-1: centre (3.05, -2.80), spans (3.05, -2.45)–(3.05, -3.15), sill 0.90, head 2.30 above floor
  - window bed2-win-2: centre (3.05, -5.10), spans (3.05, -4.75)–(3.05, -5.45), sill 0.90, head 2.30 above floor
- u-back: uE_b (3.05, -6.30) → uW_b (-3.05, -6.30), length 6.10, thickness 0.32, exterior
  - window bed2-win-b: centre (1.40, -6.30), spans (2.10, -6.30)–(0.70, -6.30), sill 0.90, head 2.30 above floor
- u-west-a: uW_b (-3.05, -6.30) → hW (-3.05, -4.90), length 1.40, thickness 0.32, exterior
  - window bed2-win-w: centre (-3.05, -5.60), spans (-3.05, -5.90)–(-3.05, -5.30), sill 1.20, head 1.90 above floor
- u-west-b~a: hW (-3.05, -4.90) → pW (-3.05, 0.40), length 5.30, thickness 0.32, exterior
  - window stair-win: centre (-3.05, -2.30), spans (-3.05, -2.65)–(-3.05, -1.95), sill 1.00, head 2.10 above floor
- u-west-b~b: pW (-3.05, 0.40) → uW_f (-3.05, 3.50), length 3.10, thickness 0.32, exterior
  - window primary-win-w: centre (-3.05, 1.90), spans (-3.05, 1.40)–(-3.05, 2.40), sill 0.80, head 2.30 above floor
- i-up-1a: pW (-3.05, 0.40) → bA (0.20, 0.40), length 3.25, thickness 0.12
  - door d-primary: centre (-1.55, 0.40), spans (-1.97, 0.40)–(-1.12, 0.40), sill 0.00, head 2.05 above floor
- i-up-1b: bA (0.20, 0.40) → pE (3.05, 0.40), length 2.85, thickness 0.12
- i-bath-w: bA (0.20, 0.40) → bB (0.20, -1.60), length 2.00, thickness 0.12
  - door d-bath: centre (0.20, -1.10), spans (0.20, -0.72)–(0.20, -1.47), sill 0.00, head 2.05 above floor
- i-bath-s: bB (0.20, -1.60) → bE (3.05, -1.60), length 2.85, thickness 0.12
- i-bed2-s: hW (-3.05, -4.90) → hC (0.20, -4.90), length 3.25, thickness 0.12
  - door d-bed2: centre (-1.50, -4.90), spans (-1.92, -4.90)–(-1.07, -4.90), sill 0.00, head 2.05 above floor
- i-bed2-w: bB (0.20, -1.60) → hC (0.20, -4.90), length 3.30, thickness 0.12

## Platforms (decks / terraces)
- porch: top y 0.58, polygon (-3.05, 3.50) (-3.05, 5.40) (1.00, 5.40) (1.00, 3.50)
- side-deck: top y 0.58, polygon (-4.65, 1.10) (-4.65, 3.30) (-3.05, 3.30) (-3.05, 1.10)

## Room maps (20 cm cells; # wall, D door/opening, W window, letters = furniture (see legend), . open floor; x across, z down)

### Living + Dining (level ground) — map x -3.45..3.45, z -4.90..3.90; column ticks at whole metres (last digit of x shown)
```
        3    2    1    0    1    2    3  
        |    |    |    |    |    |    |  
 -4.8  ##     # iiii      jjjjj      WW  
 -4.6  ##     # iiii      jjjjj      ##  
 -4.4  ##DDDD## iiii      jjjjj      ##  
 -4.2  ##.....# iiii      jjjjj      ##  
 -4.0  ##.....# iiii      jjllj      ##  
 -3.8  ##.....# iiii      jjllj      ##  
 -3.6  ##.....# iiii                 ##  
 -3.4  ##.....# iiii                 ##  
 -3.2  ##.....#    g        kk       WW  
 -3.0  ##.....#    g        kk       WW  
 -2.8  ##.....#                      WW  
 -2.6  ##mm...#                      ##  
 -2.4  ##mm...#                      ##  
 -2.2  ##mm...#                      ##  
 -2.0  ##.....#                      ##  
 -1.8  ##.....##DDDDDDDDDDDDDDDDDDDDD##  
 -1.6  ##............................##  
 -1.4  ##............................WW  
 -1.2  ##............................WW  
 -1.0  ##............................WW  
 -0.8  ##............................##  
 -0.6  ##............................##  
 -0.4  ##............................##  
 -0.2  ##...............eeeeeeeeee...##  
  0.0  ##...............eeeeeeeeee...##  
  0.2  ##............................##  
  0.4  ##.....aaaaaahhhhhhhhhhhhh....##  
  0.6  ##nnnn.aaaaaahhhhhhhhhhhhh....WW  
  0.8  ##nnnn.aabbbbhhhhhhhhhhhhh....WW  
  1.0  ##nnnn.aabbbbhhhhhhhhhhhhh....WW  
  1.2  ##nnnn.aabbbbhhhhhhhhhhhhh....WW  
  1.4  DDnnnn.aabbbbhhhhhhhhhhhhh....##  
  1.6  DD.....aabbbbhhhhhhhhhhhhh....##  
  1.8  DD.....aabbbbhhhhhhhhhhhhh....##  
  2.0  DD.....aabbbbhhhhhhhhhhhhh....##  
  2.2  DD.....aabbbbbacccaaa.........##  
  2.4  DD.....aabbbbbacccaaa.........##  
  2.6  DD.....aabbbbbaaaaaaa.........##  
  2.8  DD.....aabbbbbaaaaaaa.........##  
  3.0  DD.......bbbbb................##  
  3.2  ##............................##  
  3.4  ####DDDD####DDDDDDDD###WWWWWW###  
  3.6  ####DDDD####DDDDDDDD###WWWWWW###  
  3.8                                    
```
legend: a=rug-lv(rug), b=sofa(sofa), c=ctable(coffeeTable), d=chair1(armchair), e=media(mediaConsole), f=flamp(floorLamp), g=plant-entry(plantPot), h=dining(diningSet), i=krun(kitchenRun), j=island(island), k=stool1(barStool), l=stool2(barStool), m=plant-stair(plantPot), n=dchair1(outdoorChair)

### Kitchen (level ground) — map x -2.15..3.45, z -6.70..-1.40; column ticks at whole metres (last digit of x shown)
```
       2    1    0    1    2    3 
       |    |    |    |    |    | 
 -6.6                             
 -6.4 ##############WWWWWWWW##### 
 -6.2 ##############WWWWWWWW##### 
 -6.0 g#.....................ff## 
 -5.8 g#..bbb................ff## 
 -5.6 g#..bbb..................## 
 -5.4  #..bbb.......ccccc......WW 
 -5.2  #..bbb.......ccccc......WW 
 -5.0  #..bbb.......ccccc......WW 
 -4.8  #..bbb.......ccccc......WW 
 -4.6 D##.bbb.......ccccc......## 
 -4.4 D##.bbb.......ccccc......## 
 -4.2  #..bbb.......ccccc......## 
 -4.0  #..bbb.......ceecc......## 
 -3.8  #..bbb.......ceecc......## 
 -3.6  #..bbb..................## 
 -3.4  #..bbb..................## 
 -3.2  #....aa.......dd........WW 
 -3.0  #....aa.......dd........WW 
 -2.8  #.......................WW 
 -2.6  #.......................## 
 -2.4  #.......................## 
 -2.2  #.......................## 
 -2.0  #.......................## 
 -1.8  ##DDDDDDDDDDDDDDDDDDDDD### 
 -1.6                          WW 
 -1.4                          WW 
```
legend: a=plant-entry(plantPot), b=krun(kitchenRun), c=island(island), d=stool1(barStool), e=stool2(barStool), f=plant-k(plantPot), g=pow-van(vanity)

### Powder Room (level ground) — map x -3.45..-1.35, z -6.70..-4.10; column ticks at whole metres (last digit of x shown)
```
        3    2   
        |    |   
 -6.6            
 -6.4  ##WWW#####
 -6.2  ##WWW#####
 -6.0  ##bbbb.#  
 -5.8  ##bbbb.# a
 -5.6  WWbbbb.# a
 -5.4  WWccc..# a
 -5.2  WWccc..# a
 -5.0  ##.....# a
 -4.8  ##.....# a
 -4.6  ##DDDD## a
 -4.4  ##DDDD## a
 -4.2  ##     # a
 -4.0  ##     # a
```
legend: a=krun(kitchenRun), b=pow-van(vanity), c=pow-toilet(toilet)

### Primary Bedroom (level upper) — map x -3.45..3.45, z 0.00..3.90; column ticks at whole metres (last digit of x shown)
```
        3    2    1    0    1    2    3  
        |    |    |    |    |    |    |  
  0.1  ##               #   kkkkkk   ##  
  0.3  ######DDDDD#####################  
  0.5  ######DDDDD#####################  
  0.7  ##............................##  
  0.9  ##...jj......bdb..........ee..WW  
  1.1  ##...jj......bfffffffffffffchhWW  
  1.3  ##...jj.......fffffffffffff.hhWW  
  1.5  WW............fffffffffffff.hhWW  
  1.7  WW............fffffffffffff.hhWW  
  1.9  WW....ii......fffffffffffff.hh##  
  2.1  WW...iiii.....fffffffffffff.hhWW  
  2.3  WW..iiiiii....fffffffffffff.hhWW  
  2.5  ##..iiiiii....fffffffffffff...WW  
  2.7  ##...iiii.....fffffffffffff...WW  
  2.9  ##....ii......fffffffffffff...WW  
  3.1  ##..............aaaaaaaaa.....##  
  3.3  ##############WWWWWWWWWWWWW#####  
  3.5  ##############WWWWWWWWWWWWW#####  
  3.7  ##                                
  3.9                                    
```
legend: a=pbed(bed), b=pns1(nightstand), c=pns2(nightstand), d=plamp1(tableLamp), e=plamp2(tableLamp), f=prug(rug), g=pcurtain(curtain), h=pdresser(dresser), i=pchair(armchair), j=pplant(plantPot), k=bvan(vanity)

### Bathroom (level upper) — map x -0.20..3.45, z -2.00..0.80; column ticks at whole metres (last digit of x shown)
```
       0    1    2    3  
       |    |    |    |  
 -1.9  ##            ##  
 -1.7  ################  
 -1.5  ##...ccccccccc##  
 -1.3  DD...ccccccccc##  
 -1.1  DD...ccccccccc##  
 -0.9  DD...cccccccccWW  
 -0.7  ##............WW  
 -0.5  ##............WW  
 -0.3  ##...aaaaaa...WW  
 -0.1  ##...aaaaaa.bb##  
  0.1  ##...aaaaaa...##  
  0.3 #################  
  0.5 #################  
  0.7                ##  
```
legend: a=bvan(vanity), b=btoilet(toilet), c=btub(tub)

### Bedroom 2 (level upper) — map x -3.45..3.45, z -6.70..-1.20; column ticks at whole metres (last digit of x shown)
```
        3    2    1    0    1    2    3  
        |    |    |    |    |    |    |  
 -6.6                                    
 -6.4  ####################WWWWWWW#####  
 -6.2  ####################WWWWWWW#####  
 -6.0  ##....................gggggggg##  
 -5.8  WW............................##  
 -5.6  WW............................##  
 -5.4  WW............................WW  
 -5.2  ##.......fd...................WW  
 -5.0  #######DDDD#######............WW  
 -4.8  ##  jjjjjjjjjjjj #............WW  
 -4.6  ##bbjjjjjjjjjjjj #.......hhhhh##  
 -4.4  ##bbjjjjjjjjjjjj #.......hhhhh##  
 -4.2  ##bbjjjjjjjjjjjj #.......hhhhh##  
 -4.0  ##bbjjjjjjjjjjjj #.......hhiih##  
 -3.8  ##bbjjjjjjjjjjjj #.......hhiih##  
 -3.6  ##bbjjjjjjjjjjjj #.......hhhhh##  
 -3.4  ##bbjjjjjjjjjjjj #............##  
 -3.2  ##bbjjjjjjjjjjjj #............##  
 -3.0  ##bbjjjjjjjjjjjj #............WW  
 -2.8  ##               #............WW  
 -2.6  WW       ec      #............WW  
 -2.4  WW       cc      #............##  
 -2.2  WW               #............##  
 -2.0  WW               #............##  
 -1.8  ##               #............##  
 -1.6  ##               ###############  
 -1.4  ##               D    aaaaaaaa##  
 -1.2  ##               D    aaaaaaaa##  
```
legend: a=btub(tub), b=b2bed(bed), c=b2ns1(nightstand), d=b2ns2(nightstand), e=b2lamp1(tableLamp), f=b2lamp2(tableLamp), g=b2dresser(dresser), h=b2desk(desk), i=b2chair(diningChair), j=b2rug(rug)

### Landing (level upper) — map x -3.45..0.60, z -5.30..0.80; column ticks at whole metres (last digit of x shown)
```
        3    2    1    0   
        |    |    |    |   
 -5.2  ##       fd         
 -5.0  ##       dd         
 -4.8  #######DDDD#######  
 -4.6  ##bbgggggggggggg.#  
 -4.4  ##bbgggggggggggg.#  
 -4.2  ##bbgggggggggggg.#  
 -4.0  ##bbgggggggggggg.#  
 -3.8  ##bbgggggggggggg.#  
 -3.6  ##bbgggggggggggg.#  
 -3.4  ##bbgggggggggggg.#  
 -3.2  ##bbgggggggggggg.#  
 -3.0  ##bbgggggggggggg.#  
 -2.8  ##   ............#  
 -2.6  WW   ....ec......#  
 -2.4  WW   ....cc......#  
 -2.2  WW   ............#  
 -2.0  WW   ............#  
 -1.8  ##   ............#  
 -1.6  ##   ............###
 -1.4  ##   ............D  
 -1.2  ##   ............D  
 -1.0  ##   ............D  
 -0.8  ##   ............D  
 -0.6  ##   ............#  
 -0.4  ##   ............#  
 -0.2  ##   ............#  
  0.0  ##   ............#  
  0.2  ##   ............#  
  0.4  ######DDDDD#########
  0.6  ##                  
  0.8  ##           aaa    
```
legend: a=pns1(nightstand), b=b2bed(bed), c=b2ns1(nightstand), d=b2ns2(nightstand), e=b2lamp1(tableLamp), f=b2lamp2(tableLamp), g=b2rug(rug)

## Furniture now (world footprint corners and height)
- rug-lv rug at (-0.45, 1.65) rot 0 level ground p {"len":2.8,"wid":2.6} → footprint (-1.85, 0.35) (0.95, 0.35) (0.95, 2.95) (-1.85, 2.95), height 0.01
- sofa sofa at (-0.95, 1.85) rot 90 level ground p {"len":2.4} → footprint (-1.44, 3.05) (-1.44, 0.65) (-0.46, 0.65) (-0.46, 3.05), height 0.84
- ctable coffeeTable at (0.10, 1.85) rot 90 level ground p {"shape":"oval"} → footprint (-0.25, 2.48) (-0.25, 1.23) (0.45, 1.23) (0.45, 2.48), height 0.42
- chair1 armchair at (1.10, 1.25) rot 225 level ground → footprint (1.74, 1.29) (1.14, 1.89) (0.46, 1.21) (1.06, 0.61), height 0.84
- media mediaConsole at (1.15, -0.05) rot 180 level ground p {"tv":true} → footprint (2.15, 0.16) (0.15, 0.16) (0.15, -0.26) (2.15, -0.26), height 1.66
- flamp floorLamp at (1.45, 0.55) rot 0 level ground → footprint (1.26, 0.36) (1.64, 0.36) (1.64, 0.74) (1.26, 0.74), height 1.60
- plant-entry plantPot at (-0.72, -3.08) rot 0 level ground p {"h":1.2} → footprint (-0.95, -3.33) (-0.56, -3.33) (-0.56, -2.87) (-0.95, -2.87), height 1.03
- dining diningSet at (0.60, 1.20) rot 0 level ground p {"len":1.9,"wid":0.9,"chairs":6} → footprint (-0.72, 0.38) (1.92, 0.38) (1.92, 2.02) (-0.72, 2.02), height 0.78
- pend-dining pendant at (0.60, 1.20) rot 0 y ceiling level ground p {"style":"globe","drop":1.6} → footprint (0.40, 1.00) (0.80, 1.00) (0.80, 1.40) (0.40, 1.40), height 2.00
- krun kitchenRun at (-1.05, -4.60) rot 90 level ground p {"len":2.4,"sinkAt":0.6,"rangeAt":-0.7,"uppers":"shelves"} → footprint (-1.37, -3.34) (-1.37, -5.80) (-0.72, -5.80) (-0.72, -3.34), height 2.30
- island island at (1.10, -4.60) rot 90 level ground p {"len":1.6,"seats":2} → footprint (0.56, -3.80) (0.56, -5.40) (1.62, -5.40) (1.62, -3.80), height 0.91
- stool1 barStool at (1.10, -3.15) rot 0 level ground → footprint (0.93, -3.32) (1.27, -3.32) (1.27, -2.98) (0.93, -2.98), height 0.65
- stool2 barStool at (1.10, -3.85) rot 0 level ground → footprint (0.93, -4.02) (1.27, -4.02) (1.27, -3.68) (0.93, -3.68), height 0.65
- pend-k1 pendant at (1.10, -3.15) rot 0 y ceiling level ground p {"style":"dome","drop":1.5} → footprint (0.90, -3.35) (1.30, -3.35) (1.30, -2.95) (0.90, -2.95), height 1.67
- pend-k2 pendant at (1.10, -3.85) rot 0 y ceiling level ground p {"style":"dome","drop":1.5} → footprint (0.90, -4.05) (1.30, -4.05) (1.30, -3.65) (0.90, -3.65), height 1.67
- plant-k plantPot at (2.60, -5.90) rot 0 level ground p {"h":1.2} → footprint (2.37, -6.15) (2.76, -6.15) (2.76, -5.69) (2.37, -5.69), height 1.03
- pow-van vanity at (-2.40, -5.85) rot 0 level ground p {"len":0.9,"sinks":1,"mirror":false} → footprint (-2.85, -6.12) (-1.95, -6.12) (-1.95, -5.59) (-2.85, -5.59), height 0.90
- pow-toilet toilet at (-2.55, -5.35) rot 90 level ground → footprint (-2.90, -5.16) (-2.90, -5.54) (-2.24, -5.54) (-2.24, -5.16), height 0.95
- plant-stair plantPot at (-2.60, -2.40) rot 0 level ground p {"h":1.4} → footprint (-2.84, -2.68) (-2.42, -2.68) (-2.42, -2.18) (-2.84, -2.18), height 1.20
- pchair1 outdoorChair at (-1.15, 4.95) rot 230 level ground → footprint (-0.54, 4.90) (-1.10, 5.56) (-1.76, 5.00) (-1.20, 4.34), height 0.88
- urn1 planterUrn at (-3.90, 4.40) rot 90 level ground p {"h":0.6,"seed":9} → footprint (-4.53, 5.01) (-4.53, 3.82) (-3.30, 3.82) (-3.30, 5.01), height 1.57
- urn2 planterUrn at (0.72, 5.00) rot 0 level ground p {"h":0.6,"seed":9} → footprint (0.11, 4.37) (1.30, 4.37) (1.30, 5.60) (0.11, 5.60), height 1.57
- dchair1 outdoorChair at (-2.40, 1.00) rot -90 level ground → footprint (-1.97, 0.57) (-1.97, 1.43) (-2.83, 1.43) (-2.83, 0.57), height 0.88
- dchair2 outdoorChair at (-4.50, 1.00) rot 90 level ground → footprint (-4.93, 1.43) (-4.93, 0.57) (-4.07, 0.57) (-4.07, 1.43), height 0.88
- dtable outdoorCoffeeTable at (-3.80, 1.00) rot 90 level ground → footprint (-4.08, 1.54) (-4.08, 0.46) (-3.52, 0.46) (-3.52, 1.54), height 0.72
- dpot plantPot at (-4.40, 2.95) rot 0 level ground p {"h":0.9} → footprint (-4.60, 2.74) (-4.25, 2.74) (-4.25, 3.14) (-4.60, 3.14), height 0.79
- pbed bed at (0.90, 2.00) rot 180 level upper p {"size":"queen"} → footprint (1.78, 3.62) (0.02, 3.62) (0.02, 0.92) (1.78, 0.92), height 1.16
- pns1 nightstand at (-0.35, 0.92) rot 180 level upper p {"w":0.45} → footprint (-0.13, 1.12) (-0.57, 1.12) (-0.57, 0.72) (-0.13, 0.72), height 0.52
- pns2 nightstand at (2.15, 0.92) rot 180 level upper p {"w":0.45} → footprint (2.37, 1.12) (1.93, 1.12) (1.93, 0.72) (2.37, 0.72), height 0.52
- plamp1 tableLamp at (-0.35, 0.92) rot 0 y 4.12 level upper → footprint (-0.45, 0.82) (-0.25, 0.82) (-0.25, 1.02) (-0.45, 1.02), height 0.55
- plamp2 tableLamp at (2.15, 0.92) rot 0 y 4.12 level upper → footprint (2.05, 0.82) (2.25, 0.82) (2.25, 1.02) (2.05, 1.02), height 0.55
- prug rug at (0.90, 2.05) rot 0 level upper p {"len":2.6,"wid":2} → footprint (-0.40, 1.05) (2.20, 1.05) (2.20, 3.05) (-0.40, 3.05), height 0.01
- pcurtain curtain at (0.90, 3.32) rot 0 level upper p {"w":3.2,"h":2.5,"open":0.4} → footprint (-0.80, 3.23) (2.60, 3.23) (2.60, 3.38) (-0.80, 3.38), height 2.52
- pdresser dresser at (2.65, 1.70) rot -90 level upper → footprint (2.89, 0.95) (2.89, 2.45) (2.41, 2.45) (2.41, 0.95), height 0.78
- pchair armchair at (-1.85, 2.40) rot 135 level upper → footprint (-1.89, 3.04) (-2.49, 2.44) (-1.81, 1.76) (-1.21, 2.36), height 0.84
- pplant plantPot at (-2.05, 1.10) rot 0 level upper p {"h":1.5} → footprint (-2.30, 0.81) (-1.86, 0.81) (-1.86, 1.32) (-2.30, 1.32), height 1.28
- bvan vanity at (1.60, -0.08) rot 180 level upper p {"len":1.1,"sinks":1,"mirror":false} → footprint (2.15, 0.19) (1.05, 0.19) (1.05, -0.34) (2.15, -0.34), height 0.90
- btoilet toilet at (2.66, -0.10) rot -90 level upper → footprint (3.01, -0.29) (3.01, 0.09) (2.35, 0.09) (2.35, -0.29), height 0.95
- btub tub at (2.00, -1.14) rot 180 level upper → footprint (2.85, -0.74) (1.05, -0.74) (1.05, -1.54) (2.85, -1.54), height 1.08
- b2bed bed at (-1.30, -3.85) rot 90 level upper p {"size":"queen"} → footprint (-2.92, -2.97) (-2.92, -4.73) (-0.22, -4.73) (-0.22, -2.97), height 1.16
- b2ns1 nightstand at (-1.30, -2.55) rot 0 level upper p {"w":0.45} → footprint (-1.52, -2.75) (-1.08, -2.75) (-1.08, -2.35) (-1.52, -2.35), height 0.52
- b2ns2 nightstand at (-1.30, -5.05) rot 0 level upper p {"w":0.45} → footprint (-1.52, -5.25) (-1.08, -5.25) (-1.08, -4.85) (-1.52, -4.85), height 0.52
- b2lamp1 tableLamp at (-1.30, -2.55) rot 0 y 4.12 level upper → footprint (-1.40, -2.65) (-1.20, -2.65) (-1.20, -2.45) (-1.40, -2.45), height 0.55
- b2lamp2 tableLamp at (-1.30, -5.15) rot 0 y 4.12 level upper → footprint (-1.40, -5.25) (-1.20, -5.25) (-1.20, -5.05) (-1.40, -5.05), height 0.55
- b2dresser dresser at (1.95, -6.05) rot 180 level upper → footprint (2.70, -5.81) (1.20, -5.81) (1.20, -6.29) (2.70, -6.29), height 0.78
- b2desk desk at (2.40, -4.30) rot 180 level upper → footprint (3.05, -3.46) (1.75, -3.46) (1.75, -4.60) (3.05, -4.60), height 1.13
- b2chair diningChair at (2.40, -3.85) rot 0 level upper → footprint (2.18, -4.13) (2.62, -4.13) (2.62, -3.64) (2.18, -3.64), height 0.78
- b2rug rug at (-1.30, -3.85) rot 0 level upper p {"len":2.4,"wid":2} → footprint (-2.50, -4.85) (-0.10, -4.85) (-0.10, -2.85) (-2.50, -2.85), height 0.01
- b2art art at (-2.89, -3.85) rot 90 y 4.55 level upper p {"w":1.4,"h":0.7,"seed":8} → footprint (-2.89, -3.15) (-2.89, -4.55) (-2.86, -4.55) (-2.86, -3.15), height 0.70
- hart art at (-2.87, -2.00) rot 90 y 4.95 level upper p {"w":0.8,"h":0.6,"seed":11} → footprint (-2.87, -1.60) (-2.87, -2.40) (-2.84, -2.40) (-2.84, -1.60), height 0.60
- stair-arrive-floor downlight at (-2.60, -3.10) rot 0 y 3.60 level upper → footprint (-2.66, -3.16) (-2.54, -3.16) (-2.54, -3.04) (-2.66, -3.04), height 0.00
- up-stair-link-fix downlight at (-2.60, -3.10) rot 0 y ceiling level upper → footprint (-2.66, -3.16) (-2.54, -3.16) (-2.54, -3.04) (-2.66, -3.04), height 0.00
- stair-link-down downlight at (-2.60, -3.10) rot 0 y 3.60 level upper → footprint (-2.66, -3.16) (-2.54, -3.16) (-2.54, -3.04) (-2.66, -3.04), height 0.00

## Lint violations now (21)
- [overlap] sofa (sofa at -0.95, 1.85) overlaps dining (diningSet at 0.60, 1.20)
- [overlap] ctable (coffeeTable at 0.10, 1.85) overlaps dining (diningSet at 0.60, 1.20)
- [overlap] chair1 (armchair at 1.10, 1.25) overlaps dining (diningSet at 0.60, 1.20)
- [overlap] flamp (floorLamp at 1.45, 0.55) overlaps dining (diningSet at 0.60, 1.20)
- [circulation] sofa (sofa at -0.95, 1.85): its front (local +z side, rot 90°) cannot be reached; leave ≥ 0.6 m of open floor in front of it, connected to the room's door
- [circulation] chair1 (armchair at 1.10, 1.25): its front (local +z side, rot 225°) cannot be reached; leave ≥ 0.6 m of open floor in front of it, connected to the room's door
- [circulation] pow-van (vanity at -2.40, -5.85): its front (local +z side, rot 0°) cannot be reached; leave ≥ 0.6 m of open floor in front of it, connected to the room's door
- [in-wall] pbed (bed at 0.90, 2.00) sticks into wall 'u-front'; move it fully inside the room
- [in-wall] btoilet (toilet at 2.66, -0.10) sticks into wall 'u-east-b'; move it fully inside the room
- [in-wall] b2bed (bed at -1.30, -3.85) sticks into wall 'u-west-b~a'; move it fully inside the room
- [in-wall] b2dresser (dresser at 1.95, -6.05) sticks into wall 'u-back'; move it fully inside the room
- [in-wall] b2desk (desk at 2.40, -4.30) sticks into wall 'u-east-c'; move it fully inside the room
- [wall-item] b2art (art at -2.89, -3.85) hangs from 4.60 to 5.30 m above the floor (ceiling 2.60 m); hang art with its centre near 1.5 m and its bottom at least 0.9 m up
- [covers-opening] b2art (art at -2.89, -3.85) hangs behind b2bed (bed at -1.30, -3.85) (art bottom 4.60 m, furniture top 4.81 m); raise the art or move one of them
- [wall-item] hart (art at -2.87, -2.00) hangs from 4.99 to 5.59 m above the floor (ceiling 2.60 m); hang art with its centre near 1.5 m and its bottom at least 0.9 m up
- [blocks-window] pbed (bed at 0.90, 2.00) (top 1.16 m above the floor) stands against window 'u-front-grid' (sill 0.50 m) on wall 'u-front'; move it to a solid stretch of wall
- [blocks-door] pplant (plantPot at -2.05, 1.10) stands in the 0.85 m clearance of door 'd-primary' on wall 'i-up-1a' (opening centre at -1.55, 0.40, 0.85 m wide); move it away from the doorway
- [blocks-door] btub (tub at 2.00, -1.14) stands in the 0.85 m clearance of door 'd-bath' on wall 'i-bath-w' (opening centre at 0.20, -1.10, 0.75 m wide); move it away from the doorway
- [blocks-door] b2bed (bed at -1.30, -3.85) stands in the 0.85 m clearance of door 'd-bed2' on wall 'i-bed2-s' (opening centre at -1.50, -4.90, 0.85 m wide); move it away from the doorway
- [blocks-door] b2ns2 (nightstand at -1.30, -5.05) stands in the 0.85 m clearance of door 'd-bed2' on wall 'i-bed2-s' (opening centre at -1.50, -4.90, 0.85 m wide); move it away from the doorway
- [circulation] level 'upper': no way in (no exterior door or arriving stair reaches open floor)
