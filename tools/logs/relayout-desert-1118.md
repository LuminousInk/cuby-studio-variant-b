# Relayout desert-1118: lint 13 → 6

## Bath (bath) — ACCEPTED

lint (home) 13 → 12; this room 3 → 2; walkable 0.306 → 0.336; 1 candidates in 220 ms

- settled fixed b2-vanity (vanity): turned to face the room, back on wall 'i-bath-bed3'
- settled fixed b2-toilet (toilet): turned to face the room, back on wall 'w-front-bath'
- settled fixed b2-shower (shower): turned to face the room, back on wall 'i-fm-bath'
- remaining: [blocks-door] b2-shower (shower at 1.20, 1.11) stands in the 0.85 m clearance of door 'd-bath2' on wall 'i-fm-bath' (opening centre at 1.70, 0.60, 0.70 m wide); move it away from the doorway
- remaining: [circulation] door 'd-bath2' on wall 'i-fm-bath' cannot be walked to from the Bath side; clear a path (keep ~0.6 m free walkways)

Before:

### Bath (level main) — map x 0.20..2.60, z 0.20..4.60; column ticks at whole metres (last digit of x shown)
```
          1    2   
          |    |   
  0.3              
  0.5 D#####DDD##DD
  0.7 D#####DDD##DD
  0.9  ##eeeee..#  
  1.1  ##eeeee..#  
  1.3  ##eeeee..#  
  1.5 b##eeeee..#  
  1.7 b##.......#  
  1.9 b##.......#ff
  2.1 b##.......#ff
  2.3 b##.......#ff
  2.5 b##.......#ff
  2.7 b##.......#ff
  2.9 b##....ccc#ff
  3.1 b##dd..ccc#ff
  3.3 b##dd..ccc#ff
  3.5  ##dd..ccc#  
  3.7  ##dd..ccc#gg
  3.9  ##.......#gg
  4.1 D###WWWW#####
  4.3 D###WWWW#####
  4.5              
```
legend: a=entry-bench(bench), b=entry-rug(rug), c=b2-vanity(vanity), d=b2-toilet(toilet), e=b2-shower(shower), f=b3-dresser(dresser), g=b3-plant(plantPot)

After:

### Bath (level main) — map x 0.20..2.60, z 0.20..4.60; column ticks at whole metres (last digit of x shown)
```
          1    2   
          |    |   
  0.3              
  0.5 D#####DDD##DD
  0.7 D#####DDD##DD
  0.9  ##eeeee..#  
  1.1  ##eeeee..#  
  1.3  ##eeeee..#  
  1.5 b##eeeee..#  
  1.7 b##.......#  
  1.9 b##.......#ff
  2.1 b##.......#ff
  2.3 b##.......#ff
  2.5 b##.......#ff
  2.7 b##.......#ff
  2.9 b##....ccc#ff
  3.1 b##....ccc#ff
  3.3 b##....ccc#ff
  3.5  ##dd..ccc#  
  3.7  ##dd..ccc#gg
  3.9  ##dd.....#gg
  4.1 D###WWWW#####
  4.3 D###WWWW#####
  4.5              
```
legend: a=entry-bench(bench), b=entry-rug(rug), c=b2-vanity(vanity), d=b2-toilet(toilet), e=b2-shower(shower), f=b3-dresser(dresser), g=b3-plant(plantPot)

## Bedroom 3 (bed) — ACCEPTED

lint (home) 12 → 9; this room 3 → 0; walkable 0.137 → 0.326; 17 candidates in 2323 ms

- b3-ns1: narrowed to 0.4 m to fit beside the bed
- b3-ns2: narrowed to 0.4 m to fit beside the bed
- dropped b3-desk (desk): no sensible place
- dropped b3-chair (diningChair): no sensible place

Before:

### Bedroom 3 (level main) — map x 1.80..6.65, z 0.20..4.60; column ticks at whole metres (last digit of x shown)
```
       2    3    4    5    6   
       |    |    |    |    |   
  0.3         #cccccbb     ##  
  0.5 D##DDDD################  
  0.7 D##DDDD################  
  0.9  #...................##  
  1.1  #.............kkkkkk##  
  1.3  #.............kkkkkk##  
  1.5  #....jjjjjjjjjkkkkkk##  
  1.7  #....jjjjjjjjjkkkkkk##  
  1.9  #iii.jjjjjjjjjkkkkkkWW  
  2.1  #iii.jjjjjjjjjkkllkkWW  
  2.3  #iii.jjjjjjjjjjjll..WW  
  2.5  #iii.jjjjjjjjjjjj...WW  
  2.7  #iii.jjjjjjjjjjjj...WW  
  2.9 a#iii.jjjjjjjjjjjj...WW  
  3.1 a#iii.jjjjjjjjjjjj...WW  
  3.3 a#iii.jjjjjjjjjjjj...WW  
  3.5 a#......dddddddd.....##  
  3.7 a#.mmee.dddddddd.ff..##  
  3.9  #.mmgg.dddddddd.hh..##  
  4.1 #######################  
  4.3 #######################  
  4.5                  nnnnnn  
```
legend: a=b2-vanity(vanity), b=ens-vanity(vanity), c=ens-shower(shower), d=b3-bed(bed), e=b3-ns1(nightstand), f=b3-ns2(nightstand), g=b3-lamp1(tableLamp), h=b3-lamp2(tableLamp), i=b3-dresser(dresser), j=b3-rug(rug), k=b3-desk(desk), l=b3-chair(diningChair), m=b3-plant(plantPot), n=p-urn1(planterUrn)

After:

### Bedroom 3 (level main) — map x 1.80..6.65, z 0.20..4.60; column ticks at whole metres (last digit of x shown)
```
       2    3    4    5    6   
       |    |    |    |    |   
  0.3         #cccccbb     ##  
  0.5 D##DDDD################  
  0.7 D##DDDD################  
  0.9  #...................##  
  1.1  #...................##  
  1.3  #...................##  
  1.5  #......jjjjjjjjjjjjj##  
  1.7  #......jjjjjjjjjjjjj##  
  1.9  #......jjjjjjjjjjjjjWW  
  2.1  #iii...jjjjjjjjjjjjjWW  
  2.3  #iii...jjjjjjjjjjjjjWW  
  2.5  #iii...jjjjjjjjjjjjjWW  
  2.7  #iii...jjjjjjjjjjjjjWW  
  2.9 a#iii...jjjjjjjjjjjjjWW  
  3.1 a#iii...jjjjjjjjjjjjjWW  
  3.3 a#iii.....ddddddddd..WW  
  3.5 a#iii.....ddddddddd..##  
  3.7 a#kk....ffdddddddddee##  
  3.9  #kk....hfdddddddddeg##  
  4.1 #######################  
  4.3 #######################  
  4.5                  llllll  
```
legend: a=b2-vanity(vanity), b=ens-vanity(vanity), c=ens-shower(shower), d=b3-bed(bed), e=b3-ns1(nightstand), f=b3-ns2(nightstand), g=b3-lamp1(tableLamp), h=b3-lamp2(tableLamp), i=b3-dresser(dresser), j=b3-rug(rug), k=b3-plant(plantPot), l=p-urn1(planterUrn)

## Bedroom 2 (bed) — ACCEPTED

lint (home) 9 → 8; this room 1 → 0; walkable 0.354 → 0.394; 12 candidates in 1261 ms

- dropped b2-dresser (dresser): no sensible place

Before:

### Bedroom 2 (level main) — map x -1.40..2.80, z -5.65..-1.00; column ticks at whole metres (last digit of x shown)
```
        1    0    1    2   
        |    |    |    |   
 -5.6                      
 -5.4 ##########WWWWWWWW###
 -5.2 ##########WWWWWWWW###
 -5.0 a##...............#mm
 -4.8 a##f..............#mm
 -4.6 a##h..............#  
 -4.4  ##f..............#  
 -4.2 d##ddjjjjjjjjjj...#  
 -4.0 d##ddjjjjjjjjjj.ii#  
 -3.8 d##ddjjjjjjjjjj.ii#  
 -3.6 d##ddjjjjjjjjjj.ii#  
 -3.4 d##ddjjjjjjjjjj.ii#ll
 -3.2 d##ddjjjjjjjjjj.ii#ll
 -3.0 d##ddjjjjjjjjjj.ii#ll
 -2.8 d##ddjjjjjjjjjj.ii#ll
 -2.6 d##ddjjjjjjjjjj.ii#ll
 -2.4  ##e.jjjjjjjjjj...#ll
 -2.2  ##g.jjjjjjjjjj...#  
 -2.0  ##e..............#  
 -1.8  ##...............#  
 -1.5  ##...............#  
 -1.4  ######DDDD#########D
 -1.2  DDcc                
 -1.0  DDcc                
```
legend: a=k-run(kitchenRun), b=living-art(art on wall), c=hall-plant(plantPot), d=b2-bed(bed), e=b2-ns1(nightstand), f=b2-ns2(nightstand), g=b2-lamp1(tableLamp), h=b2-lamp2(tableLamp), i=b2-dresser(dresser), j=b2-rug(rug), k=pri-ns1(nightstand), l=pri-dresser(dresser), m=pri-plant(plantPot)

After:

### Bedroom 2 (level main) — map x -1.40..2.80, z -5.65..-1.00; column ticks at whole metres (last digit of x shown)
```
        1    0    1    2   
        |    |    |    |   
 -5.6                      
 -5.4 ##########WWWWWWWW###
 -5.2 ##########WWWWWWWW###
 -5.0 a##.iiiiiiiiii...g#ll
 -4.8 a##.iiiiiiiiii...e#ll
 -4.6 a##.iiiiiiiiiidddd#  
 -4.4  ##.iiiiiiiiiidddd#  
 -4.2  ##.iiiiiiiiiidddd#  
 -4.0  ##.iiiiiiiiiidddd#  
 -3.8  ##.iiiiiiiiiidddd#  
 -3.6  ##.iiiiiiiiiidddd#  
 -3.4  ##.iiiiiiiiiidddd#kk
 -3.2  ##.iiiiiiiiiidddd#kk
 -3.0  ##.iiiiiiiiiidddd#kk
 -2.8  ##.iiiiiiiiii...f#kk
 -2.6  ##.iiiiiiiiii...h#kk
 -2.4  ##..............f#kk
 -2.2  ##...............#  
 -2.0  ##...............#  
 -1.8  ##...............#  
 -1.5  ##...............#  
 -1.4  ######DDDD#########D
 -1.2  DDcc                
 -1.0  DDcc                
```
legend: a=k-run(kitchenRun), b=living-art(art on wall), c=hall-plant(plantPot), d=b2-bed(bed), e=b2-ns1(nightstand), f=b2-ns2(nightstand), g=b2-lamp1(tableLamp), h=b2-lamp2(tableLamp), i=b2-rug(rug), j=pri-ns1(nightstand), k=pri-dresser(dresser), l=pri-plant(plantPot)

## Primary Suite (bed) — ACCEPTED

lint (home) 8 → 6; this room 2 → 0; walkable 0.216 → 0.359; 14 candidates in 2163 ms

- dropped pri-dresser (dresser): no sensible place
- dropped pri-bench (bench): no sensible place

Before:

### Primary Suite (level main) — map x 2.00..6.65, z -5.65..-1.00; column ticks at whole metres (last digit of x shown)
```
      2    3    4    5    6   
      |    |    |    |    |   
 -5.6                         
 -5.4 W######WWWWWWWWW######  
 -5.2 W######WWWWWWWWW######  
 -5.0 dbnnigfffffffffffhjh##  
 -4.8 bbnnggfffffffffffhhh##  
 -4.6 aa....fffffffffff...##  
 -4.4 aa...lllllllllllll..##  
 -4.2 aa...lllllllllllll..##  
 -4.0 aa...lllllllllllll..##  
 -3.8 aa...lllllllllllll..##  
 -3.6 aa...lllllllllllll..##  
 -3.4 aakkklllllllllllll..##  
 -3.2 aakkklllllllllllll..##  
 -3.0 aakkklllllllllllll..WW  
 -2.8 cckkklllllllllllll..WW  
 -2.6 eckkklllllllllllll..WW  
 -2.4 cckkk...............WW  
 -2.2   ......mmmmmmm.....WW  
 -2.0   ......mmmmmmm.....WW  
 -1.8   ..................##  
 -1.5   ..................##  
 -1.4 ###DDDD#########DDDD##  
 -1.2                     ##  
 -1.0                     ##  
```
legend: a=b2-bed(bed), b=b2-ns1(nightstand), c=b2-ns2(nightstand), d=b2-lamp1(tableLamp), e=b2-lamp2(tableLamp), f=pri-bed(bed), g=pri-ns1(nightstand), h=pri-ns2(nightstand), i=pri-lamp1(tableLamp), j=pri-lamp2(tableLamp), k=pri-dresser(dresser), l=pri-rug(rug), m=pri-bench(bench), n=pri-plant(plantPot)

After:

### Primary Suite (level main) — map x 2.00..6.65, z -5.65..-1.00; column ticks at whole metres (last digit of x shown)
```
      2    3    4    5    6   
      |    |    |    |    |   
 -5.6                         
 -5.4 W######WWWWWWWWW######  
 -5.2 W######WWWWWWWWW######  
 -5.0 dbllgigfffffffffffhj##  
 -4.8 bbllgggfffffffffffhh##  
 -4.6 aa.....fffffffffff..##  
 -4.4 aa...kkkkkkkkkkkkkkk##  
 -4.2 aa...kkkkkkkkkkkkkkk##  
 -4.0 aa...kkkkkkkkkkkkkkk##  
 -3.8 aa...kkkkkkkkkkkkkkk##  
 -3.6 aa...kkkkkkkkkkkkkkk##  
 -3.4 aa...kkkkkkkkkkkkkkk##  
 -3.2 aa...kkkkkkkkkkkkkkk##  
 -3.0 aa...kkkkkkkkkkkkkkkWW  
 -2.8 cc...kkkkkkkkkkkkkkkWW  
 -2.6 ec...kkkkkkkkkkkkkkkWW  
 -2.4 cc..................WW  
 -2.2   ..................WW  
 -2.0   ..................WW  
 -1.8   ..................##  
 -1.5   ..................##  
 -1.4 ###DDDD#########DDDD##  
 -1.2                     ##  
 -1.0                     ##  
```
legend: a=b2-bed(bed), b=b2-ns1(nightstand), c=b2-ns2(nightstand), d=b2-lamp1(tableLamp), e=b2-lamp2(tableLamp), f=pri-bed(bed), g=pri-ns1(nightstand), h=pri-ns2(nightstand), i=pri-lamp1(tableLamp), j=pri-lamp2(tableLamp), k=pri-rug(rug), l=pri-plant(plantPot)
