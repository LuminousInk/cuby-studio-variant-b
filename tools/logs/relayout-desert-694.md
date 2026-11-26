# Relayout desert-694: lint 2 → 0

## Living · Kitchen · Dining (living) — ACCEPTED

lint (home) 2 → 1; this room 1 → 0; walkable 0.547 → 0.537; 12 candidates in 8574 ms


Before:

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
 -1.5  WW...............................#mm
 -1.3  ##...............................#  
 -1.1  ##.....gggggggggggg..............#  
 -0.9  ##.....gggggggggggg..............#  
 -0.7  ##.....gggggggggggg..............#  
 -0.5  ##.....gggggggggggg..............###
 -0.3  ##.....gggggggggggg..............D  
 -0.1  ##.....ggggggggggggaaa...........D  
  0.1  DD......hhaaiiaajjbbbbb..........D  
  0.3  DD......hhaaiiaajjbbbbb..........D  
  0.5  DD.......aaaaaaaaabbbbb...ccc....D  
  0.7  DD.......aaaaaaaaabbbbb...ccc....D  
  0.9  DD.......aaaaaaaaabbbbb...ccc....D  
  1.1  DD.......aaakkkkkkbbbbb...ccc....D  
  1.3  DD.......aaakkkkkkbbbbb...ccc....#  
  1.5  DD.......aaakkkkkkbbbbb...ccc....#  
  1.7  DD.......aaakkkkkkbbbbb..........#  
  1.9  DD.......aaakkkkkkbbbbb..........#  
  2.1  DD.......aaakkkkkkaaaa...........#  
  2.3  DDeee.......kkkkkk...............#  
  2.5  DDeee.......kkkkkk...............#  
  2.7  DDeee............................#ll
  2.9  ##.dd............................#ll
  3.1  #####WWWWWWWW#####WWWWWWWWWWWW######
  3.3  #####WWWWWWWW#####WWWWWWWWWWWW######
  3.5                                      
```
legend: a=rug-living(rug), b=sofa(sofa), c=ctable(coffeeTable), d=flamp(floorLamp), e=plant-living(plantPot), f=krun(kitchenRun), g=island(island), h=stool1(barStool), i=stool2(barStool), j=stool3(barStool), k=dining(diningSet), l=plant-entry(plantPot), m=vanity(vanity)

After:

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

## Bedroom (bed) — ACCEPTED

lint (home) 1 → 0; this room 1 → 0; walkable 0.422 → 0.451; 20 candidates in 1649 ms

- settled fixed bward (wardrobe): turned to face the room, back on wall 'w-bed-front'

Before:

### Bedroom (level main) — map x 2.10..6.65, z -3.60..3.60; column ticks at whole metres (last digit of x shown)
```
          3    44   55   66  
          |    ||   ||   ||  
 -3.5                        
 -3.3 ################WWWW## 
 -3.1 ################WWWW## 
 -2.9  #..................## 
 -2.7  #..................## 
 -2.5 b#...ege............## 
 -2.3 b#...eeeddddddddd...## 
 -2.1 b#ccccccddddddddd...## 
 -1.9 b#ccccccddddddddd...## 
 -1.7  #ccccccddddddddd...## 
 -1.5  #ccccccddddddddd...WW 
 -1.3  #ccccccddddddddd...WW 
 -1.1  #ccccccddddddddd...WW 
 -0.9  #ccccccddddddddd...WW 
 -0.7  #ccccccddddddddd...## 
 -0.5 D##cccccddddddddd...## 
 -0.3   ##.fhfddddddddd...## 
 -0.1   .##fff............## 
  0.1   ..##..............## 
  0.3   ...##.............## 
  0.5   .kk.##............## 
  0.7   .kk..DD...........## 
  0.9 a ......DD..........WW 
  1.1 a .......DD....jjjjjWW 
  1.3 a ........##...jjjjjWW 
  1.5 a .........##..jjjjjWW 
  1.7 a ..........##.jjjjj## 
  1.9 a ...........##.....## 
  2.1 a ............##....## 
  2.3   ..iiiiiii....##...## 
  2.5   ..iiiiiii.....##..## 
  2.7   ..iiiiiii.......#.## 
  2.9   ..iiiiiii........### 
  3.1 #####DDDDDDDDDDDD##### 
  3.3 #####DDDDDDDDDDDD##### 
  3.5       lllll            
```
legend: a=bench-entry(bench), b=shower(shower), c=bed(bed), d=brug(rug), e=ns1(nightstand), f=ns2(nightstand), g=lamp1(tableLamp), h=lamp2(tableLamp), i=bward(wardrobe), j=bchair(armchair), k=plant-bed(plantPot), l=lantern(outdoorCoffeeTable)

After:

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
