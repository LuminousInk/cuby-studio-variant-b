# Layout brief: Palisades 694 (desert-694)

World plan coordinates in metres (x → east/right, z → south/front). Heights are absolute unless stated.

## Level 'main' (Main level), floor at y = 0.45, flat ceiling 2.75 m above the floor

### Rooms
- living "Living · Kitchen · Dining" (living, vaulted): x -6.25..0.30, z -3.20..3.20; polygon (-6.25, 3.20) (0.30, 3.20) (0.30, -3.20) (-6.25, -3.20)
- entry "Entry" (entry): x 0.30..2.50, z -0.50..3.20; polygon (0.30, 3.20) (2.50, 3.20) (2.50, -0.50) (0.30, -0.50)
- bath "Bath" (bath): x 0.30..2.50, z -3.20..-0.50; polygon (0.30, -0.50) (2.50, -0.50) (2.50, -3.20) (0.30, -3.20)
- bed "Bedroom" (bed): x 2.50..6.25, z -3.20..3.20; polygon (2.50, 3.20) (6.25, 3.20) (6.25, -3.20) (2.50, -3.20)

### Walls (centre lines; faces are ± thickness/2) and openings
- w-fl-front: w_fl (-6.25, 3.20) → w_fm (0.30, 3.20), length 6.55, thickness 0.32, exterior
  - window liv-win-a: centre (-4.65, 3.20), spans (-5.55, 3.20)–(-3.75, 3.20), sill 0.55, head 2.45 above floor
  - window din-win: centre (-1.65, 3.20), spans (-2.85, 3.20)–(-0.45, 3.20), sill 0.55, head 2.45 above floor
- w-entry-front: w_fm (0.30, 3.20) → w_fr (2.50, 3.20), length 2.20, thickness 0.32, exterior
  - door d-front: centre (1.40, 3.20), spans (0.93, 3.20)–(1.88, 3.20), sill 0.00, head 2.10 above floor
- w-bed-front: w_fr (2.50, 3.20) → e_fr (6.25, 3.20), length 3.75, thickness 0.32, exterior
  - slider bed-slider: centre (4.40, 3.20), spans (3.20, 3.20)–(5.60, 3.20), sill 0.00, head 2.35 above floor
- w-east: e_fr (6.25, 3.20) → e_br (6.25, -3.20), length 6.40, thickness 0.32, exterior
  - window bed-win-e1: centre (6.25, 1.20), spans (6.25, 1.58)–(6.25, 0.83), sill 0.90, head 2.60 above floor
  - window bed-win-e2: centre (6.25, -1.20), spans (6.25, -0.85)–(6.25, -1.55), sill 1.50, head 2.30 above floor
- w-back-bed: e_br (6.25, -3.20) → e_bm (2.50, -3.20), length 3.75, thickness 0.32, exterior
  - window bed-win-n: centre (5.65, -3.20), spans (6.05, -3.20)–(5.25, -3.20), sill 1.10, head 2.40 above floor
- w-back-bath: e_bm (2.50, -3.20) → w_bm (0.30, -3.20), length 2.20, thickness 0.32, exterior
  - window bath-win: centre (1.40, -3.20), spans (1.75, -3.20)–(1.05, -3.20), sill 1.70, head 2.40 above floor
- w-back-kitchen: w_bm (0.30, -3.20) → w_br (-6.25, -3.20), length 6.55, thickness 0.32, exterior
  - window kit-win: centre (-3.00, -3.20), spans (-1.80, -3.20)–(-4.20, -3.20), sill 1.15, head 2.45 above floor
- w-west-back: w_br (-6.25, -3.20) → w_wm (-6.25, -0.40), length 2.80, thickness 0.32, exterior
  - window kit-win-w: centre (-6.25, -1.70), spans (-6.25, -2.10)–(-6.25, -1.30), sill 1.00, head 2.50 above floor
- w-west-front: w_wm (-6.25, -0.40) → w_fl (-6.25, 3.20), length 3.60, thickness 0.32, exterior
  - slider liv-slider: centre (-6.25, 1.40), spans (-6.25, -0.10)–(-6.25, 2.90), sill 0.00, head 2.50 above floor
- i-bath-w: w_bm (0.30, -3.20) → m_split_w (0.30, -0.50), length 2.70, thickness 0.12
- i-entry-w: m_split_w (0.30, -0.50) → w_fm (0.30, 3.20), length 3.70, thickness 0.12
  - opening o-living: centre (0.30, 0.50), spans (0.30, -0.30)–(0.30, 1.30), sill 0.00, head 2.40 above floor
- i-bath-e: e_bm (2.50, -3.20) → m_split_e (2.50, -0.50), length 2.70, thickness 0.12
- i-entry-e: m_split_e (2.50, -0.50) → e_fr (6.25, 3.20), length 5.27, thickness 0.12
  - door d-bed: centre (3.92, 0.90), spans (3.60, 0.59)–(4.24, 1.22), sill 0.00, head 2.10 above floor
- i-bath-s: m_split_w (0.30, -0.50) → m_split_e (2.50, -0.50), length 2.20, thickness 0.12
  - door d-bath: centre (1.90, -0.50), spans (1.50, -0.50)–(2.30, -0.50), sill 0.00, head 2.10 above floor

## Platforms (decks / terraces)
- deck-front: top y 0.43, polygon (0.60, 3.20) (0.60, 5.30) (6.50, 5.30) (6.50, 3.20)
- deck-west: top y 0.43, polygon (-8.90, -0.40) (-8.90, 3.20) (-6.25, 3.20) (-6.25, -0.40)

## Room maps (20 cm cells; # wall, D door/opening, W window, letters = furniture (see legend), . open floor; x across, z down)

### Living · Kitchen · Dining (level main) — map x -6.65..0.70, z -3.60..3.60; column ticks at whole metres (last digit of x shown)
```
         6    5    4    3    2    1    0   
         |    |    |    |    |    |    |   
 -3.5                                      
 -3.3  ###########WWWWWWWWWWWW#############
 -3.1  ###########WWWWWWWWWWWW#############
 -2.9  ##fffffffff......................#  
 -2.7  ##fffffffff......................#mm
 -2.5  ##fffffffff......................#mm
 -2.3  ##...............................#mm
 -2.1  ##...............................#mm
 -1.9  WW...............................#mm
 -1.7  WW...............................#mm
 -1.5  WW...............dd..............#mm
 -1.3  ##...............dd..............#  
 -1.1  ##.....ggggggggggggbbbbbbbbbb....#  
 -0.9  ##.....ggggggggggggbbbbbbbbbb....#  
 -0.7  ##.....ggggggggggggbbbbbbbbbb....#  
 -0.5  ##.....ggggggggggggbbbbbbbbbbaa..###
 -0.3  ##.....ggggggggggggbbbbbbbbbbaa..D  
 -0.1  ##.....ggggggggggggaaaaaaaaaaaa..D  
  0.1  DD......hh..ii..jjaaaaaaaaaaaaa..D  
  0.3  DD......hh..ii..jjaaaccccccaaaa..D  
  0.5  DD...............aaaaccccccaaaa..D  
  0.7  DD...............aaaaccccccaaaa..D  
  0.9  DD...............aaaaaaaaaaaaaa..D  
  1.1  DD...............aaaaaaaaaaaaaa..D  
  1.3  DD...............aaaaaaaaaaaaaa..#  
  1.5  DD......kkkkkkkk.aaaaaaaaaaaaaa..#  
  1.7  DD......kkkkkkkk.aaaaaaaaaaaaaa..#  
  1.9  DD......kkkkkkkk.................#  
  2.1  DD......kkkkkkkk.................#  
  2.3  DD......kkkkkkkk.................#  
  2.5  DD......kkkkkkkk.................#  
  2.7  DD.............................ee#ll
  2.9  ##.............................ee#ll
  3.1  #####WWWWWWWW#####WWWWWWWWWWWW######
  3.3  #####WWWWWWWW#####WWWWWWWWWWWW######
  3.5                                      
```
legend: a=rug-living(rug), b=sofa(sofa), c=ctable(coffeeTable), d=flamp(floorLamp), e=plant-living(plantPot), f=krun(kitchenRun), g=island(island), h=stool1(barStool), i=stool2(barStool), j=stool3(barStool), k=dining(diningSet), l=plant-entry(plantPot), m=vanity(vanity)

### Entry (level main) — map x -0.10..2.90, z -0.90..3.60; column ticks at whole metres (last digit of x shown)
```
       0             
       |             
 -0.8  ##           d
 -0.6  #######DDDD##d
 -0.4  #######DDDD##d
 -0.2  DD.......... #
  0.0  DD..........  
  0.2  DD..........  
  0.4  DD..........  
  0.6  DD..........  
  0.8  DD..........  
  1.0  DD.......bb.  
  1.2  DD.......bb.  
  1.4  ##.......bb.  
  1.6  ##.......bb.  
  1.8  ##.......bb.  
  2.0  ##.......bb.  
  2.2  ##..........  
  2.4  ##..........  
  2.6 a##cc........  
  2.8 a##cc........  
  3.0 #####DDDDD#####
  3.2 #####DDDDD#####
  3.4 #####DDDDD#####
  3.6                
```
legend: a=plant-living(plantPot), b=bench-entry(bench), c=plant-entry(plantPot), d=brug(rug)

### Bath (level main) — map x -0.10..2.90, z -3.60..-0.10; column ticks at whole metres (last digit of x shown)
```
       0             
       |             
 -3.5                
 -3.3 ######WWW######
 -3.1 ######WWW######
 -2.9  ##..bb...... f
 -2.7  ##aabb...... e
 -2.5  ##aabb.ccccc  
 -2.3  ##aa...ccccc  
 -2.1  ##aa...ccccc d
 -1.9  ##aa...ccccc d
 -1.7  ##aa........ d
 -1.5  ##aa........ d
 -1.3  ##.......... d
 -1.1  ##.......... d
 -0.9  ##.......... d
 -0.7  ##.......... d
 -0.5  #######DDDD##d
 -0.3  DD          ##
 -0.1  DD           #
```
legend: a=vanity(vanity), b=toilet(toilet), c=shower(shower), d=brug(rug), e=ns1(nightstand), f=lamp1(tableLamp)

### Bedroom (level main) — map x 2.10..6.65, z -3.60..3.60; column ticks at whole metres (last digit of x shown)
```
          3    44   55   66  
          |    ||   ||   ||  
 -3.5                        
 -3.3 ################WWWW## 
 -3.1 ################WWWW## 
 -2.9  #.ge.cccccccc.hf.kk## 
 -2.7  #.ee.cccccccc.ff.kk## 
 -2.5 b#....cccccccc......## 
 -2.3 b#....cccccccc......## 
 -2.1 b#.dddddddddddddd...## 
 -1.9 b#.dddddddddddddd...## 
 -1.7  #.dddddddddddddd...## 
 -1.5  #.dddddddddddddd...WW 
 -1.3  #.dddddddddddddd...WW 
 -1.1  #.dddddddddddddd...WW 
 -0.9  #.dddddddddddddd...WW 
 -0.7  #.dddddddddddddd...## 
 -0.5 D##dddddddddddddd...## 
 -0.3   ##................## 
 -0.1   .##...............## 
  0.1   ..##..............## 
  0.3   ...##.............## 
  0.5   ....##............## 
  0.7   .....DD...........## 
  0.9 a ......DD..........WW 
  1.1 a .......DD....jjjjjWW 
  1.3 a ........##...jjjjjWW 
  1.5 a .........##..jjjjjWW 
  1.7 a ..........##.jjjjj## 
  1.9 a ...........##jjjjj## 
  2.1 a ............##....## 
  2.3   .............##...## 
  2.5   ..iiiiiii.....##..## 
  2.7   ..iiiiiii.......#.## 
  2.9   ..iiiiiii........### 
  3.1 #####DDDDDDDDDDDD##### 
  3.3 #####DDDDDDDDDDDD##### 
  3.5       lllll            
```
legend: a=bench-entry(bench), b=shower(shower), c=bed(bed), d=brug(rug), e=ns1(nightstand), f=ns2(nightstand), g=lamp1(tableLamp), h=lamp2(tableLamp), i=bward(wardrobe), j=bchair(armchair), k=plant-bed(plantPot), l=lantern(outdoorCoffeeTable)

## Furniture now (world footprint corners and height)
- rug-living rug at (-1.65, 0.63) rot 0 p {"len":2.6,"wid":2.4} → footprint (-2.95, -0.57) (-0.35, -0.57) (-0.35, 1.84) (-2.95, 1.84), height 0.01
- sofa sofa at (-1.65, -0.76) rot 0 p {"len":2} → footprint (-2.65, -1.25) (-0.65, -1.25) (-0.65, -0.27) (-2.65, -0.27), height 0.84
- ctable coffeeTable at (-1.65, 0.53) rot 0 p {"shape":"oval"} → footprint (-2.27, 0.18) (-1.02, 0.18) (-1.02, 0.88) (-2.27, 0.88), height 0.42
- lounge model:lounge_chair at (-2.49, 1.98) rot 150
- flamp floorLamp at (-2.87, -1.34) rot 0 → footprint (-3.06, -1.53) (-2.68, -1.53) (-2.68, -1.15) (-3.06, -1.15), height 1.60
- plant-living plantPot at (-0.04, 2.73) rot 180 p {"h":1.6} → footprint (0.23, 3.03) (-0.24, 3.03) (-0.24, 2.51) (0.23, 2.51), height 1.36
- art-living art at (0.24, -1.73) rot -90 y 1.40 p {"w":1,"h":1.2,"seed":6} → footprint (0.23, -2.24) (0.23, -1.24) (0.21, -1.24) (0.21, -2.24), height 1.20
- krun kitchenRun at (-5.05, -2.71) rot 0 p {"len":1.5,"sinkAt":0.2,"rangeAt":-0.5,"uppers":"cabinets","fridge":true} → footprint (-6.00, -3.04) (-4.30, -3.04) (-4.30, -2.38) (-6.00, -2.38), height 2.30
- island island at (-3.90, -0.60) rot 0 p {"len":2.4,"seats":3} → footprint (-5.10, -1.14) (-2.70, -1.14) (-2.70, -0.08) (-5.10, -0.08), height 0.91
- stool1 barStool at (-4.70, 0.15) rot 180 → footprint (-4.53, 0.32) (-4.87, 0.32) (-4.87, -0.02) (-4.53, -0.02), height 0.65
- stool2 barStool at (-3.90, 0.15) rot 180 → footprint (-3.73, 0.32) (-4.07, 0.32) (-4.07, -0.02) (-3.73, -0.02), height 0.65
- stool3 barStool at (-3.10, 0.15) rot 180 → footprint (-2.93, 0.32) (-3.27, 0.32) (-3.27, -0.02) (-2.93, -0.02), height 0.65
- pend1 pendant at (-4.70, -0.60) rot 0 y ceiling p {"style":"dome","drop":1.3} → footprint (-4.90, -0.80) (-4.50, -0.80) (-4.50, -0.40) (-4.90, -0.40), height 1.47
- pend2 pendant at (-3.10, -0.60) rot 0 y ceiling p {"style":"dome","drop":1.3} → footprint (-3.30, -0.80) (-2.90, -0.80) (-2.90, -0.40) (-3.30, -0.40), height 1.47
- dining diningSet at (-3.96, 1.93) rot 90 p {"len":1.2,"wid":0.85,"chairs":4} → footprint (-4.76, 2.53) (-4.76, 1.33) (-3.16, 1.33) (-3.16, 2.53), height 0.78
- pend3 pendant at (-3.96, 1.93) rot 0 y ceiling p {"style":"globe","drop":1.55} → footprint (-4.16, 1.73) (-3.76, 1.73) (-3.76, 2.13) (-4.16, 2.13), height 1.95
- bench-entry bench at (2.15, 1.50) rot -90 → footprint (2.34, 0.87) (2.34, 2.13) (1.96, 2.13) (1.96, 0.87), height 0.45
- plant-entry plantPot at (0.65, 2.80) rot 0 p {"h":1.2} → footprint (0.42, 2.55) (0.81, 2.55) (0.81, 3.01) (0.42, 3.01), height 1.03
- art-entry art at (0.37, 2.00) rot 90 y 1.35 p {"w":0.9,"h":0.6,"seed":11} → footprint (0.37, 2.45) (0.37, 1.55) (0.40, 1.55) (0.40, 2.45), height 0.60
- vanity vanity at (0.64, -2.05) rot 90 p {"len":1.4,"sinks":1} → footprint (0.37, -1.35) (0.37, -2.75) (0.90, -2.75) (0.90, -1.35), height 1.63
- toilet toilet at (1.16, -2.66) rot 0 → footprint (0.97, -3.01) (1.35, -3.01) (1.35, -2.35) (0.97, -2.35), height 0.95
- shower shower at (2.00, -2.20) rot -90 p {"w":0.9,"d":0.9} → footprint (2.45, -2.65) (2.45, -1.75) (1.54, -1.75) (1.54, -2.65), height 2.13
- bed bed at (4.09, -1.41) rot 0 p {"size":"queen"} → footprint (3.21, -3.03) (4.97, -3.03) (4.97, -0.33) (3.21, -0.33), height 1.16
- brug rug at (4.09, -1.23) rot 0 p {"len":2.65,"wid":1.8} → footprint (2.76, -2.14) (5.42, -2.14) (5.42, -0.33) (2.76, -0.33), height 0.01
- ns1 nightstand at (2.89, -2.83) rot 0 p {"w":0.5} → footprint (2.64, -3.04) (3.14, -3.04) (3.14, -2.63) (2.64, -2.63), height 0.52
- ns2 nightstand at (5.32, -2.83) rot 0 p {"w":0.5} → footprint (5.07, -3.04) (5.57, -3.04) (5.57, -2.63) (5.07, -2.63), height 0.52
- lamp1 tableLamp at (2.85, -2.83) rot 0 y 0.97 → footprint (2.75, -2.94) (2.95, -2.94) (2.95, -2.73) (2.75, -2.73), height 0.55
- lamp2 tableLamp at (5.28, -2.83) rot 0 y 0.97 → footprint (5.18, -2.94) (5.38, -2.94) (5.38, -2.73) (5.18, -2.73), height 0.55
- bward wardrobe at (3.60, 2.73) rot 180 p {"len":1.5} → footprint (4.35, 3.04) (2.85, 3.04) (2.85, 2.41) (4.35, 2.41), height 2.40
- bchair armchair at (5.61, 1.50) rot -90 → footprint (6.08, 1.07) (6.08, 1.92) (5.13, 1.92) (5.13, 1.07), height 0.84
- art-bed art at (4.09, -3.03) rot 0 y 1.81 p {"w":1.4,"h":0.7,"seed":3} → footprint (3.39, -3.03) (4.79, -3.03) (4.79, -3.01) (3.39, -3.01), height 0.70
- plant-bed plantPot at (5.82, -2.80) rot -90 p {"h":1.3} → footprint (6.08, -3.04) (6.08, -2.63) (5.61, -2.63) (5.61, -3.04), height 1.12
- ochair-a outdoorChair at (2.80, 4.70) rot 90 → footprint (2.37, 5.13) (2.37, 4.27) (3.23, 4.27) (3.23, 5.13), height 0.88
- ochair-b outdoorChair at (4.70, 4.70) rot -90 → footprint (5.13, 4.27) (5.13, 5.13) (4.27, 5.13) (4.27, 4.27), height 0.88
- otable outdoorCoffeeTable at (3.75, 4.70) rot 90 → footprint (3.47, 5.24) (3.47, 4.16) (4.03, 4.16) (4.03, 5.24), height 0.72
- lantern outdoorCoffeeTable at (3.75, 3.60) rot 0 → footprint (3.21, 3.32) (4.29, 3.32) (4.29, 3.88) (3.21, 3.88), height 0.72
- urn1 planterUrn at (1.70, 4.90) rot 0 p {"h":1.05,"seed":2} → footprint (1.03, 4.24) (2.30, 4.24) (2.30, 5.58) (1.03, 5.58), height 2.00
- urn2 planterUrn at (5.90, 5.00) rot 0 p {"h":0.65,"seed":6} → footprint (5.27, 4.38) (6.51, 4.38) (6.51, 5.60) (5.27, 5.60), height 1.62
- osofa outdoorSofa at (-7.90, 2.00) rot 90 p {"len":2} → footprint (-8.33, 3.00) (-8.33, 1.00) (-7.47, 1.00) (-7.47, 3.00), height 0.88
- otable-w outdoorCoffeeTable at (-7.10, 1.40) rot 90 → footprint (-7.38, 1.94) (-7.38, 0.86) (-6.82, 0.86) (-6.82, 1.94), height 0.72
- ochair-w outdoorChair at (-7.00, 0.40) rot 180 → footprint (-6.57, 0.83) (-7.43, 0.83) (-7.43, -0.03) (-6.57, -0.03), height 0.88
- urn3 planterUrn at (-8.25, 0.25) rot 0 p {"h":0.7,"seed":4} → footprint (-8.86, -0.36) (-7.61, -0.36) (-7.61, 0.88) (-8.86, 0.88), height 1.66

## Lint violations now (0)
