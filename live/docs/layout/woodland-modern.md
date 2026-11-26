# Layout brief: Canyon Modern (woodland-modern)

World plan coordinates in metres (x → east/right, z → south/front). Heights are absolute unless stated.

## Level 'main' (Main level), floor at y = 0.90, flat ceiling 2.75 m above the floor

### Rooms
- great "Great Room" (living, vaulted): x -5.20..2.60, z -5.00..3.40; polygon (-5.20, 3.40) (0.00, 3.40) (2.60, 3.40) (2.60, -1.60) (2.60, -5.00) (-5.20, -5.00) (-5.20, -1.00) (-5.20, 3.00)
- primary "Primary Suite" (bed): x -10.00..-5.20, z -1.00..3.00; polygon (-10.00, 3.00) (-5.20, 3.00) (-5.20, -1.00) (-7.40, -1.00) (-10.00, -1.00)
- pbath "Primary Bath" (bath): x -10.00..-7.40, z -5.00..-1.00; polygon (-10.00, -1.00) (-7.40, -1.00) (-7.40, -5.00) (-10.00, -5.00)
- closet "Walk-in Closet" (closet): x -7.40..-5.20, z -5.00..-1.00; polygon (-7.40, -1.00) (-5.20, -1.00) (-5.20, -5.00) (-7.40, -5.00)
- dining "Dining" (dining, vaulted): x 2.60..8.40, z -1.60..3.40; polygon (2.60, 3.40) (8.40, 3.40) (8.40, 2.60) (8.40, -1.20) (8.40, -1.60) (5.00, -1.60) (2.60, -1.60)
- pantry "Pantry + Laundry" (laundry): x 2.60..5.00, z -5.00..-1.60; polygon (2.60, -1.60) (5.00, -1.60) (5.00, -5.00) (2.60, -5.00)
- mud "Mud Hall" (entry): x 5.00..8.40, z -5.00..-1.20; polygon (5.00, -1.60) (8.40, -1.60) (8.40, -1.20) (8.40, -4.00) (8.40, -5.00) (5.00, -5.00)
- bed2 "Bedroom 2" (bed): x 8.40..11.40, z -1.20..2.60; polygon (8.40, 2.60) (11.40, 2.60) (11.40, -1.20) (8.40, -1.20)
- bed3 "Bedroom 3" (bed): x 11.40..15.00, z -1.20..2.60; polygon (11.40, 2.60) (15.00, 2.60) (15.00, -1.20) (12.40, -1.20) (11.40, -1.20)
- hall "Hall" (hall): x 8.40..12.40, z -4.00..-1.20; polygon (8.40, -1.20) (11.40, -1.20) (12.40, -1.20) (12.40, -4.00) (8.40, -4.00)
- bath2 "Bath" (bath): x 12.40..15.00, z -4.00..-1.20; polygon (12.40, -1.20) (15.00, -1.20) (15.00, -4.00) (12.40, -4.00)

### Walls (centre lines; faces are ± thickness/2) and openings
- w-l-front: l_fl (-10.00, 3.00) → l_fr (-5.20, 3.00), length 4.80, thickness 0.32, exterior
  - slider l-slider: centre (-7.45, 3.00), spans (-8.65, 3.00)–(-6.25, 3.00), sill 0.00, head 2.40 above floor
- w-c-stub: l_fr (-5.20, 3.00) → c_fl (-5.20, 3.40), length 0.40, thickness 0.32, exterior
- w-c-front-cedar: c_fl (-5.20, 3.40) → c_fm (0.00, 3.40), length 5.20, thickness 0.32, exterior
  - slider c-slider: centre (-2.60, 3.40), spans (-4.05, 3.40)–(-1.15, 3.40), sill 0.00, head 2.50 above floor
- w-c-front-metal: c_fm (0.00, 3.40) → c_fr (2.60, 3.40), length 2.60, thickness 0.32, exterior
- w-r-front: c_fr (2.60, 3.40) → r_fr (8.40, 3.40), length 5.80, thickness 0.32, exterior
  - window r-tall: centre (3.95, 3.40), spans (3.48, 3.40)–(4.43, 3.40), sill 0.35, head 2.75 above floor
  - window r-wide: centre (6.60, 3.40), spans (5.65, 3.40)–(7.55, 3.40), sill 0.85, head 2.35 above floor
- w-r-east-a: r_fr (8.40, 3.40) → r_e1 (8.40, 2.60), length 0.80, thickness 0.32, exterior
- w-r-east-b: r_e1 (8.40, 2.60) → e_mid_w (8.40, -1.20), length 3.80, thickness 0.32, exterior
- w-r-east-c~a: e_mid_w (8.40, -1.20) → r_mid_e (8.40, -1.60), length 0.40, thickness 0.32, exterior
- w-r-east-c~b: r_mid_e (8.40, -1.60) → r_e2 (8.40, -4.00), length 2.40, thickness 0.32, exterior
  - door re-door: centre (8.40, -2.60), spans (8.40, -2.15)–(8.40, -3.05), sill 0.00, head 2.10 above floor
- w-r-east-d: r_e2 (8.40, -4.00) → r_br (8.40, -5.00), length 1.00, thickness 0.32, exterior
- w-e-front~a: r_e1 (8.40, 2.60) → e_div_f (11.40, 2.60), length 3.00, thickness 0.32, exterior
  - window e-win1: centre (9.90, 2.60), spans (9.05, 2.60)–(10.75, 2.60), sill 0.80, head 2.30 above floor
- w-e-front~b: e_div_f (11.40, 2.60) → e_fr (15.00, 2.60), length 3.60, thickness 0.32, exterior
  - window e-win2: centre (13.40, 2.60), spans (12.55, 2.60)–(14.25, 2.60), sill 0.80, head 2.30 above floor
- w-e-east~a: e_fr (15.00, 2.60) → e_mid_e (15.00, -1.20), length 3.80, thickness 0.32, exterior
  - window e-win3: centre (15.00, 0.70), spans (15.00, 1.30)–(15.00, 0.10), sill 0.90, head 2.30 above floor
- w-e-east~b: e_mid_e (15.00, -1.20) → e_br (15.00, -4.00), length 2.80, thickness 0.32, exterior
- w-e-back: e_br (15.00, -4.00) → e_bath_b (12.40, -4.00), length 2.60, thickness 0.32, exterior
  - window e-win4: centre (13.70, -4.00), spans (14.15, -4.00)–(13.25, -4.00), sill 1.50, head 2.20 above floor
- w-e-back2: e_bath_b (12.40, -4.00) → r_e2 (8.40, -4.00), length 4.00, thickness 0.32, exterior
  - window e-win5: centre (10.40, -4.00), spans (10.80, -4.00)–(10.00, -4.00), sill 1.40, head 2.20 above floor
- w-r-back: r_br (8.40, -5.00) → r_div_b (5.00, -5.00), length 3.40, thickness 0.32, exterior
  - door r-back-door: centre (6.80, -5.00), spans (7.28, -5.00)–(6.33, -5.00), sill 0.00, head 2.20 above floor
- w-r-back2: r_div_b (5.00, -5.00) → c_br (2.60, -5.00), length 2.40, thickness 0.32, exterior
- w-c-back: c_br (2.60, -5.00) → l_br (-5.20, -5.00), length 7.80, thickness 0.32, exterior
  - window c-kitchen-win: centre (-1.30, -5.00), spans (-0.10, -5.00)–(-2.50, -5.00), sill 1.12, head 2.25 above floor
- w-l-back: l_br (-5.20, -5.00) → l_div_b (-7.40, -5.00), length 2.20, thickness 0.32, exterior
  - window l-closet-win: centre (-6.30, -5.00), spans (-6.00, -5.00)–(-6.60, -5.00), sill 1.60, head 2.25 above floor
- w-l-back2: l_div_b (-7.40, -5.00) → l_bl (-10.00, -5.00), length 2.60, thickness 0.32, exterior
  - window l-bath-win: centre (-8.70, -5.00), spans (-8.00, -5.00)–(-9.40, -5.00), sill 1.50, head 2.30 above floor
- w-l-west-a: l_bl (-10.00, -5.00) → l_mid_w (-10.00, -1.00), length 4.00, thickness 0.32, exterior
- w-l-west-b: l_mid_w (-10.00, -1.00) → l_fl (-10.00, 3.00), length 4.00, thickness 0.32, exterior
  - window l-west-win: centre (-10.00, 1.00), spans (-10.00, 0.20)–(-10.00, 1.80), sill 0.75, head 2.35 above floor
- i-l-c: l_br (-5.20, -5.00) → l_mid_e (-5.20, -1.00), length 4.00, thickness 0.32
- i-l-c2: l_mid_e (-5.20, -1.00) → l_fr (-5.20, 3.00), length 4.00, thickness 0.32
  - door d-primary: centre (-5.20, -0.45), spans (-5.20, -0.90)–(-5.20, 0.00), sill 0.00, head 2.10 above floor
- i-l-mid: l_mid_w (-10.00, -1.00) → l_div (-7.40, -1.00), length 2.60, thickness 0.12
  - door d-pbath: centre (-9.48, -1.00), spans (-9.89, -1.00)–(-9.07, -1.00), sill 0.00, head 2.10 above floor
- i-l-mid2: l_div (-7.40, -1.00) → l_mid_e (-5.20, -1.00), length 2.20, thickness 0.12
- i-l-div: l_div (-7.40, -1.00) → l_div_b (-7.40, -5.00), length 4.00, thickness 0.12
  - opening d-closet: centre (-7.40, -3.60), spans (-7.40, -3.15)–(-7.40, -4.05), sill 0.00, head 2.10 above floor
- i-c-r: c_br (2.60, -5.00) → r_mid_w (2.60, -1.60), length 3.40, thickness 0.16, exterior
  - door d-pantry: centre (2.60, -3.30), spans (2.60, -3.72)–(2.60, -2.87), sill 0.00, head 2.10 above floor
- i-c-r2: r_mid_w (2.60, -1.60) → c_fr (2.60, 3.40), length 5.00, thickness 0.16, exterior
  - opening o-dining: centre (2.60, 1.00), spans (2.60, -0.60)–(2.60, 2.60), sill 0.00, head 2.45 above floor
- i-r-mid: r_mid_w (2.60, -1.60) → r_div (5.00, -1.60), length 2.40, thickness 0.12
- i-r-mid2: r_div (5.00, -1.60) → r_mid_e (8.40, -1.60), length 3.40, thickness 0.12
  - opening o-mud: centre (6.60, -1.60), spans (6.00, -1.60)–(7.20, -1.60), sill 0.00, head 2.20 above floor
- i-r-div: r_div (5.00, -1.60) → r_div_b (5.00, -5.00), length 3.40, thickness 0.12
- i-e-mid: e_mid_w (8.40, -1.20) → e_div_m (11.40, -1.20), length 3.00, thickness 0.12
  - door d-bed2: centre (9.50, -1.20), spans (9.08, -1.20)–(9.93, -1.20), sill 0.00, head 2.10 above floor
- i-e-mid2: e_div_m (11.40, -1.20) → e_bath (12.40, -1.20), length 1.00, thickness 0.12
  - door d-bed3: centre (11.90, -1.20), spans (11.50, -1.20)–(12.30, -1.20), sill 0.00, head 2.10 above floor
- i-e-mid3: e_bath (12.40, -1.20) → e_mid_e (15.00, -1.20), length 2.60, thickness 0.12
- i-e-div: e_div_f (11.40, 2.60) → e_div_m (11.40, -1.20), length 3.80, thickness 0.12
- i-e-bath: e_bath (12.40, -1.20) → e_bath_b (12.40, -4.00), length 2.80, thickness 0.12
  - door d-bath2: centre (12.40, -2.60), spans (12.40, -2.20)–(12.40, -3.00), sill 0.00, head 2.10 above floor

## Platforms (decks / terraces)
- porch: top y 0.88, polygon (-13.60, 3.00) (-13.60, 5.60) (-5.20, 5.60) (-5.20, 3.00)
- terrace: top y 0.87, polygon (-5.20, 3.40) (-5.20, 6.70) (2.60, 6.70) (2.60, 3.40)

## Room maps (20 cm cells; # wall, D door/opening, W window, letters = furniture (see legend), . open floor; x across, z down)

### Great Room (level main) — map x -5.60..3.00, z -5.40..3.80; column ticks at whole metres (last digit of x shown)
```
         5    4    3    2    1    0    1    2    3
         |    |    |    |    |    |    |    |    |
 -5.3                                             
 -5.1 ################WWWWWWWWWWWW################
 -4.9 ################WWWWWWWWWWWW################
 -4.7  ##ggg..................................##  
 -4.5  ##ggg.....hhhhh........................##  
 -4.3  ##ggg.....hhhhh........................##  
 -4.1 m##ggg.....hhhhh........................##  
 -3.9 m##ggg.....hhhhh.i......................##  
 -3.7 m##ggg.....hhhhh.i......................DD  
 -3.5 m##ggg.....hhhhh........................DD  
 -3.3 m##ggg.....hhhhh........................DD  
 -3.1 m##ggg.....hhhhh.j......................DD  
 -2.9 m##ggg.....hhhhh.j......................DD  
 -2.7 m##ggg.....hhhhh........................##  
 -2.5 m##ggg.....hhhhh........................##  
 -2.3 m##ggg.....hhhhh.k......................##  
 -2.1 m##ggg.....hhhhh.k......................##  
 -1.9 m##ggg.....hhhhh........................##  
 -1.7  ##ggg.....hhhhh........................##  
 -1.5  ##ggg.....hhhhh........................##  
 -1.3  ##ggg..................................##ll
 -1.1  ##.....................................##  
 -0.9 ###.....................................##  
 -0.7  DD.......d.............................##  
 -0.5  DD...adddddaaaaaaabbbbb................DD  
 -0.3  DD...aaddddaaaaaaabbbbb................DD  
 -0.1  DD...aaddddaaaaaaabbbbb................DD  
  0.1  ##...aadddddcccaaabbbbb................DD  
  0.3  ##fffaaadaaacccaaabbbbb................DD  
  0.5  ##fffaaaaaaacccaaabbbbb................DD  
  0.7  ##fffaaaaaaacccaaabbbbb................DD  
  0.9  ##fffaaaaaaacccaaabbbbb................DD  
  1.1  ##fffaaaaaaacccaaabbbbb................DD  
  1.3  ##fffaaaaaaaaaaaaabbbbb................DD  
  1.5  ##fffaaaaaaaaaaaaabbbbb................DD  
  1.7  ##fffaaaaaaaaaaaaabbbbb................DD  
  1.9  ##fff..................................DD  
  2.1  ##fff..................................DD  
  2.3  ##fff..................................DD  
  2.5  ##fff..................................DD  
  2.7  ##.....................................##  
  2.9 ###.....................ee..............##  
  3.1 ###.....................ee..............##  
  3.3  #######DDDDDDDDDDDDDD######################
  3.5  #######DDDDDDDDDDDDDD######################
  3.7                                             
```
legend: a=rug-living(rug), b=sofa(sofa), c=ctable(coffeeTable), d=chair2(armchair), e=flamp(floorLamp), f=fire(fireplace), g=krun(kitchenRun), h=island(island), i=stool1(barStool), j=stool2(barStool), k=stool3(barStool), l=shelves(shelving), m=pward(wardrobe)

### Primary Suite (level main) — map x -10.40..-4.80, z -1.40..3.40; column ticks at whole metres (last digit of x shown)
```
        0    9    8    7    6    5
        |    |    |    |    |    |
 -1.3  ##     j     ##         ##b
 -1.1  ##DDDD#################### 
 -0.9  ##....ddcccccccccchh....DD 
 -0.7  ##....edcccccccccchi....DD 
 -0.5  ##......cccccccccc......DD 
 -0.3  ##......cccccccccc......DD 
 -0.1  ##......cccccccccc......DD 
  0.1  ##....fffffffffffffff...## 
  0.3  WW....fffffffffffffff...##a
  0.5  WW....fffffffffffffff...##a
  0.7  WW....fffffffffffffff...##a
  0.9  WW....fffffffffffffff...##a
  1.1  WW....fffffffffffffff...##a
  1.3  WW....fffffffffffffff...##a
  1.5  WW....fffffffffffffff...##a
  1.7  WW....fffffffffffffff...##a
  1.9  ##....fffffffffffffff...##a
  2.1  ##....fffffffffffffff...##a
  2.3  ##....fffffffffffffff...##a
  2.5  ##....fffffffffffffff...##a
  2.7  ##......................## 
  2.9  ########DDDDDDDDDDDD###### 
  3.1  ########DDDDDDDDDDDD###### 
  3.3                          ###
```
legend: a=fire(fireplace), b=krun(kitchenRun), c=pbed(bed), d=pns2(nightstand), e=plamp2(tableLamp), f=prug(rug), g=pcurtain(curtain), h=pns3(nightstand), i=plamp3(tableLamp), j=ptoilet(toilet)

### Primary Bath (level main) — map x -10.40..-7.00, z -5.40..-0.60; column ticks at whole metres (last digit of x shown)
```
        0    9    8    
        |    |    |    
 -5.3                  
 -5.1  ####WWWWWWW#####
 -4.9  ####WWWWWWW#####
 -4.7  ##...........## 
 -4.5  ##.eeeeeeeee.## 
 -4.3  ##.eeeeeeeee.## 
 -4.1  ##.eeeeeeeee.## 
 -3.9  ##.eeeeeeeee.DD 
 -3.7  ##...........DD 
 -3.5  ##dd.........DD 
 -3.3  ##dd.........DD 
 -3.1  ##dd.........## 
 -2.9  ##dd.....ffff## 
 -2.7  ##dd.....ffff## 
 -2.5  ##dd.....ffff## 
 -2.3  ##.......ffff## 
 -2.1  ##.......ffff## 
 -1.9  ##...........## 
 -1.7  ##.....g.....## 
 -1.5  ##.....g.....## 
 -1.3  ##.....g.....## 
 -1.1  ##.....g.....## 
 -0.9  ##DDDD##########
 -0.7  ##    cbaaaaaaaa
 -0.5  ##      aaaaaaaa
```
legend: a=pbed(bed), b=pns2(nightstand), c=plamp2(tableLamp), d=pvan(vanity), e=ptub(tub), f=pshower(shower), g=ptoilet(toilet)

### Walk-in Closet (level main) — map x -7.80..-4.80, z -5.40..-0.60; column ticks at whole metres (last digit of x shown)
```
          7    6    5 
          |    |    | 
 -5.3                 
 -5.1 ######WWW#######
 -4.9 ######WWW#######
 -4.7   #.........##aa
 -4.5   #.........##aa
 -4.3   #.........##aa
 -4.1   #......fff##aa
 -3.9   D......fff##aa
 -3.7   D......fff##aa
 -3.5   D......fff##aa
 -3.3   D......fff##aa
 -3.1   #......fff##aa
 -2.9 ee#......fff##aa
 -2.7 ee#......fff##aa
 -2.5 ee#......fff##aa
 -2.3 ee#......fff##aa
 -2.1 ee#......fff##aa
 -1.9   #......fff##aa
 -1.7   #.........##aa
 -1.5   #.........##aa
 -1.3   #.........##aa
 -1.1   #.........##  
 -0.9 ##############  
 -0.7 bbbbbbcd    DD  
 -0.5 bbbbbb      DD  
```
legend: a=krun(kitchenRun), b=pbed(bed), c=pns3(nightstand), d=plamp3(tableLamp), e=pshower(shower), f=pward(wardrobe)

### Dining (level main) — map x 2.20..8.80, z -2.00..3.80; column ticks at whole metres (last digit of x shown)
```
          3    4    5    6    7    8   
          |    |    |    |    |    |   
 -1.9  ##          #                ## 
 -1.7  ##################DDDDDD####### 
 -1.5  ##...........................## 
 -1.3  ##bbbbbb.....................###
 -1.1  ##...........................###
 -0.9  ##...........................## 
 -0.7  ##...........................## 
 -0.5  DD...........................## 
 -0.3  DD.........aaaaaaaaa.........## 
 -0.1  DD.........aaaaaaaaa.........##c
  0.1  DD.........aaaaaaaaa.........##c
  0.3  DD.........aaaaaaaaa.........##c
  0.5  DD.........aaaaaaaaa.........##c
  0.7  DD.........aaaaaaaaa.........##c
  0.9  DD.........aaaaaaaaa.........##c
  1.1  DD.........aaaaaaaaa.........##c
  1.3  DD.........aaaaaaaaa.........##c
  1.5  DD.........aaaaaaaaa.........##c
  1.7  DD.........aaaaaaaaa.........##d
  1.9  DD.........aaaaaaaaa.........##d
  2.1  DD.........aaaaaaaaa.........## 
  2.3  DD.........aaaaaaaaa.........## 
  2.5  DD...........................###
  2.7  ##...........................###
  2.9  ##...........................## 
  3.1  ##...........................## 
  3.3 ######WWWWW######WWWWWWWWWW##### 
  3.5 ######WWWWW######WWWWWWWWWW##### 
  3.7                                  
```
legend: a=dining(diningSet), b=shelves(shelving), c=b2bed(bed), d=b2ns(nightstand)

### Pantry + Laundry (level main) — map x 2.20..5.40, z -5.40..-1.20; column ticks at whole metres (last digit of x shown)
```
          3    4    5 
          |    |    | 
 -5.3                 
 -5.1 ################
 -4.9 ################
 -4.7  ##..........#  
 -4.5  ##..........#  
 -4.3  ##..........#  
 -4.1  ##..........#  
 -3.9  ##..........#  
 -3.7  DD..........#  
 -3.5  DD..........#  
 -3.3  DD..........#  
 -3.1  DD..........#  
 -2.9  DD..........#  
 -2.7  ##..........#  
 -2.5  ##..........#  
 -2.3  ##..........#  
 -2.1  ##..........#  
 -1.9  ##..........#  
 -1.7  ##..........#  
 -1.5  ##             
 -1.3  ##aaaaaa       
```
legend: a=shelves(shelving)

### Mud Hall (level main) — map x 4.60..8.80, z -5.40..-0.80; column ticks at whole metres (last digit of x shown)
```
        5    6    7    8    
        |    |    |    |    
 -5.3                       
 -5.1 #########DDDD#######  
 -4.9 #########DDDD#######  
 -4.7   #...............##  
 -4.5   #...............##  
 -4.3   #...............##  
 -4.1   #...............####
 -3.9   #...............####
 -3.7   #...............##  
 -3.5   #...............##  
 -3.3   #...............##  
 -3.1   #...............##  
 -2.9   #...............DD  
 -2.7   #...............DD  
 -2.5   #...............DD  
 -2.3   #...............DD  
 -2.1   #...............##  
 -1.9   #...............##  
 -1.7   #...............##  
 -1.5                   ##  
 -1.3                   ####
 -1.1                   ####
 -0.9                   ##  
```
legend: (empty)

### Bedroom 2 (level main) — map x 8.00..11.80, z -1.60..3.00; column ticks at whole metres (last digit of x shown)
```
      8    9    0    1    
      |    |    |    |    
 -1.5  ##                 
 -1.3  ##                 
 -1.1  ####DDDDD########DD
 -0.9  ##.............##  
 -0.7  ##.............##  
 -0.5  ##.............##  
 -0.3  ##.............##  
 -0.1  ##aaaaaaaaaaaaa##j 
  0.1  ##aaaaaaaaaaaaa##h 
  0.3  ##aaaaaaaaaaaaa##ff
  0.5  ##aaaaaaaaaaaaa##ff
  0.7  ##aaaaaaaaaaaaa##ff
  0.9  ##aaaaaaaaaaaaa##ff
  1.1  ##aaaaaaaaaaaaa##ff
  1.3  ##aaaaaaaaaaaaa##ff
  1.5  ##aaaaaaaaaaaaa##ff
  1.7  ##bb...........##ff
  1.9  ##bd.......cec.##ff
  2.1  ##.........ccc.##i 
  2.3  ##.............##i 
  2.5  ####WWWWWWWWW######
  2.7  ####WWWWWWWWW######
  2.9  ##                 
```
legend: a=b2bed(bed), b=b2ns(nightstand), c=b2ns2(nightstand), d=b2lamp1(tableLamp), e=b2lamp2(tableLamp), f=b3bed(bed), g=b3ns(nightstand), h=b3ns2(nightstand), i=b3lamp1(tableLamp), j=b3lamp2(tableLamp)

### Bedroom 3 (level main) — map x 11.00..15.40, z -1.60..3.00; column ticks at whole metres (last digit of x shown)
```
      1    2    3    4    5 
      |    |    |    |    | 
 -1.5       ##   hhhhh ii## 
 -1.3       ##           ## 
 -1.1 ###DDD############### 
 -0.9  ##........ggggggg.## 
 -0.7  ##........ggggggg.## 
 -0.5  ##................## 
 -0.3  ##................## 
 -0.1 a##f...............## 
  0.1 a##d...............## 
  0.3 a##bbbbbbbbbbbbb...WW 
  0.5 a##bbbbbbbbbbbbb...WW 
  0.7 a##bbbbbbbbbbbbb...WW 
  0.9 a##bbbbbbbbbbbbb...WW 
  1.1 a##bbbbbbbbbbbbb...WW 
  1.3 a##bbbbbbbbbbbbb...## 
  1.5 a##bbbbbbbbbbbbb...## 
  1.7  ##bbbbbbbbbbbbb...## 
  1.9  ##bbbbbbbbbbbbb...## 
  2.1  ##e...............## 
  2.3  ##e...............## 
  2.5 ########WWWWWWWW##### 
  2.7 ########WWWWWWWW##### 
  2.9                       
```
legend: a=b2bed(bed), b=b3bed(bed), c=b3ns(nightstand), d=b3ns2(nightstand), e=b3lamp1(tableLamp), f=b3lamp2(tableLamp), g=b3dresser(dresser), h=bshower(shower), i=btoilet(toilet)

### Hall (level main) — map x 8.00..12.80, z -4.40..-0.80; column ticks at whole metres (last digit of x shown)
```
      8    9    0    1    2    
      |    |    |    |    |    
 -4.3  ##                      
 -4.1  #########WWWW###########
 -3.9  #########WWWW###########
 -3.7  ##..................##  
 -3.5  ##..................##  
 -3.3  ##..................##  
 -3.1  ##..................##  
 -2.9  DD..................DD  
 -2.7  DD..................DD  
 -2.5  DD..................DD  
 -2.3  DD..................DD  
 -2.1  ##..................##  
 -1.9  ##..................##  
 -1.7  ##..................##  
 -1.5  ##..................##  
 -1.3  ##..................##  
 -1.1  ####DDDDD########DDD####
 -0.9  ##             ##       
```
legend: (empty)

### Bath (level main) — map x 12.00..15.40, z -4.40..-0.80; column ticks at whole metres (last digit of x shown)
```
      2    3    4    5 
      |    |    |    | 
 -4.3                  
 -4.1 ######WWWWW##### 
 -3.9 ######WWWWW##### 
 -3.7  ##...bbbbbb..## 
 -3.5  ##...bbbbbb..## 
 -3.3  ##...bbbbbb..## 
 -3.1  ##...........## 
 -2.9  DD...........## 
 -2.7  DD...........## 
 -2.5  DD...........## 
 -2.3  DD...........## 
 -2.1  ##...ccccc...## 
 -1.9  ##...ccccc.dd## 
 -1.7  ##...ccccc.dd## 
 -1.5  ##...ccccc.dd## 
 -1.3  ##...........## 
 -1.1 D############### 
 -0.9       aaaaaaa ## 
```
legend: a=b3dresser(dresser), b=bvan(vanity), c=bshower(shower), d=btoilet(toilet)

## Furniture now (world footprint corners and height)
- osofa outdoorSofa at (-0.10, 5.40) rot 180 p {"len":2.2} → footprint (1.00, 5.83) (-1.20, 5.83) (-1.20, 4.97) (1.00, 4.97), height 0.88
- ochair outdoorChair at (-2.30, 5.40) rot 180 → footprint (-1.87, 5.83) (-2.73, 5.83) (-2.73, 4.97) (-1.87, 4.97), height 0.88
- otable outdoorCoffeeTable at (-1.20, 6.15) rot 0 → footprint (-1.74, 5.87) (-0.66, 5.87) (-0.66, 6.43) (-1.74, 6.43), height 0.72
- urn1 planterUrn at (2.10, 6.10) rot 0 p {"h":0.82,"seed":3} → footprint (1.45, 5.49) (2.67, 5.49) (2.67, 6.65) (1.45, 6.65), height 1.78
- urn2 planterUrn at (-4.60, 5.90) rot 0 p {"h":0.6,"seed":7} → footprint (-5.16, 5.37) (-3.96, 5.37) (-3.96, 6.54) (-5.16, 6.54), height 1.55
- bowl1 lowPlanter at (0.50, 6.30) rot 0 → footprint (0.20, 6.00) (0.80, 6.00) (0.80, 6.60) (0.20, 6.60), height 0.57
- ac model:aircon at (2.15, 3.95) rot 0
- pchair1 outdoorChair at (-10.80, 4.40) rot 20 → footprint (-11.35, 4.14) (-10.54, 3.85) (-10.25, 4.66) (-11.06, 4.95), height 0.88
- pchair2 outdoorChair at (-8.90, 4.40) rot -20 → footprint (-9.16, 3.85) (-8.35, 4.14) (-8.64, 4.95) (-9.45, 4.66), height 0.88
- rug-living rug at (-2.90, 0.60) rot 0 p {"len":3,"wid":2.5} → footprint (-4.40, -0.65) (-1.40, -0.65) (-1.40, 1.85) (-4.40, 1.85), height 0.01
- sofa sofa at (-1.30, 0.60) rot -90 p {"len":2.6} → footprint (-0.81, -0.70) (-0.81, 1.90) (-1.79, 1.90) (-1.79, -0.70), height 0.84
- ctable coffeeTable at (-2.70, 0.60) rot 90 p {"shape":"oval"} → footprint (-3.05, 1.23) (-3.05, -0.03) (-2.35, -0.02) (-2.35, 1.23), height 0.42
- chair2 armchair at (-3.60, -0.20) rot 20 → footprint (-4.16, -0.50) (-3.36, -0.79) (-3.04, 0.10) (-3.84, 0.39), height 0.84
- flamp floorLamp at (-0.55, 2.95) rot 0 → footprint (-0.74, 2.76) (-0.36, 2.76) (-0.36, 3.14) (-0.74, 3.14), height 1.60
- fire fireplace at (-4.86, 1.35) rot 90 p {"len":2.4,"h":2.9} → footprint (-5.04, 2.55) (-5.04, 0.15) (-4.46, 0.15) (-4.46, 2.55), height 2.90
- krun kitchenRun at (-4.72, -3.00) rot 90 p {"len":3.6,"sinkAt":0.5,"rangeAt":-1.1,"uppers":"none"} → footprint (-5.04, -1.20) (-5.04, -4.80) (-4.39, -4.80) (-4.39, -1.20), height 2.30
- island island at (-2.85, -3.00) rot 90 p {"len":3,"seats":3} → footprint (-3.39, -1.50) (-3.39, -4.50) (-2.33, -4.50) (-2.33, -1.50), height 0.91
- stool1 barStool at (-2.10, -3.80) rot -90 → footprint (-1.93, -3.97) (-1.93, -3.63) (-2.27, -3.63) (-2.27, -3.97), height 0.65
- stool2 barStool at (-2.10, -3.00) rot -90 → footprint (-1.93, -3.17) (-1.93, -2.83) (-2.27, -2.83) (-2.27, -3.17), height 0.65
- stool3 barStool at (-2.10, -2.20) rot -90 → footprint (-1.93, -2.37) (-1.93, -2.03) (-2.27, -2.03) (-2.27, -2.37), height 0.65
- pend1 pendant at (-2.85, -2.40) rot 0 y ceiling p {"style":"dome","drop":1.35} → footprint (-3.05, -2.60) (-2.65, -2.60) (-2.65, -2.20) (-3.05, -2.20), height 1.52
- pend2 pendant at (-2.85, -3.60) rot 0 y ceiling p {"style":"dome","drop":1.35} → footprint (-3.05, -3.80) (-2.65, -3.80) (-2.65, -3.40) (-3.05, -3.40), height 1.52
- dining diningSet at (5.50, 1.00) rot 90 p {"len":2.2,"wid":1,"chairs":6} → footprint (4.63, 2.47) (4.63, -0.47) (6.37, -0.47) (6.37, 2.47), height 0.78
- pend3 pendant at (5.50, 1.00) rot 0 y ceiling p {"style":"globe","drop":1.6,"dia":0.5} → footprint (5.25, 0.75) (5.75, 0.75) (5.75, 1.25) (5.25, 1.25), height 2.10
- shelves shelving at (3.40, -1.30) rot 0 p {"len":1.4} → footprint (2.70, -1.47) (4.10, -1.47) (4.10, -1.13) (2.70, -1.13), height 2.24
- pbed bed at (-7.59, 0.69) rot 0 p {"size":"king"} → footprint (-8.64, -0.93) (-6.55, -0.93) (-6.55, 1.77) (-8.64, 1.77), height 1.16
- pns2 nightstand at (-8.83, -0.73) rot 0 p {"w":0.34} → footprint (-9.00, -0.94) (-8.66, -0.94) (-8.66, -0.53) (-9.00, -0.53), height 0.52
- plamp2 tableLamp at (-8.83, -0.73) rot 0 y 1.42 → footprint (-8.93, -0.84) (-8.73, -0.84) (-8.73, -0.63) (-8.93, -0.63), height 0.55
- prug rug at (-7.59, 1.34) rot 0 p {"len":3,"wid":2.55} → footprint (-9.10, 0.07) (-6.09, 0.07) (-6.09, 2.62) (-9.10, 2.62), height 0.01
- part art at (-7.59, -0.93) rot 0 y 2.26 p {"w":1.5,"h":0.7,"seed":2} → footprint (-8.34, -0.93) (-6.84, -0.93) (-6.84, -0.91) (-8.34, -0.91), height 0.70
- pcurtain curtain at (-7.45, 2.96) rot 0 p {"w":3,"h":2.55,"open":0.35} → footprint (-9.05, 2.87) (-5.85, 2.87) (-5.85, 3.02) (-9.05, 3.02), height 2.57
- pns3 nightstand at (-6.36, -0.73) rot 0 p {"w":0.34} → footprint (-6.53, -0.94) (-6.19, -0.94) (-6.19, -0.53) (-6.53, -0.53), height 0.52
- plamp3 tableLamp at (-6.36, -0.73) rot 0 y 1.42 → footprint (-6.46, -0.84) (-6.26, -0.84) (-6.26, -0.63) (-6.46, -0.63), height 0.55
- pvan vanity at (-9.57, -3.00) rot 90 p {"len":1.4,"sinks":2,"mirror":false} → footprint (-9.84, -2.30) (-9.84, -3.70) (-9.31, -3.70) (-9.31, -2.30), height 0.90
- ptub tub at (-8.70, -4.20) rot 0 → footprint (-9.55, -4.60) (-7.75, -4.60) (-7.75, -3.80) (-9.55, -3.80), height 1.08
- pshower shower at (-7.91, -2.50) rot -90 p {"w":1,"d":0.9} → footprint (-7.46, -3.00) (-7.46, -2.00) (-8.37, -2.00) (-8.37, -3.00), height 2.13
- ptoilet toilet at (-8.70, -1.43) rot 180 → footprint (-8.51, -1.08) (-8.89, -1.08) (-8.89, -1.74) (-8.51, -1.74), height 0.95
- pward wardrobe at (-5.67, -3.00) rot -90 p {"len":2.4} → footprint (-5.36, -4.20) (-5.36, -1.80) (-5.99, -1.80) (-5.99, -4.20), height 2.40
- b2bed bed at (10.18, 0.70) rot 90 p {"size":"queen"} → footprint (8.56, 1.58) (8.56, -0.18) (11.26, -0.18) (11.26, 1.58), height 1.16
- b2ns nightstand at (8.85, 1.85) rot 90 p {"w":0.45} → footprint (8.65, 2.07) (8.65, 1.63) (9.05, 1.63) (9.05, 2.07), height 0.52
- b2ns2 nightstand at (10.70, 1.95) rot 90 p {"w":0.45} → footprint (10.50, 2.17) (10.50, 1.73) (10.90, 1.73) (10.90, 2.17), height 0.52
- b2lamp1 tableLamp at (8.85, 1.85) rot 0 y 1.42 → footprint (8.75, 1.75) (8.95, 1.75) (8.95, 1.95) (8.75, 1.95), height 0.55
- b2lamp2 tableLamp at (10.70, 1.95) rot 0 y 1.42 → footprint (10.60, 1.85) (10.80, 1.85) (10.80, 2.05) (10.60, 2.05), height 0.55
- b3bed bed at (13.09, 1.09) rot 90 p {"size":"queen"} → footprint (11.47, 1.96) (11.47, 0.21) (14.17, 0.21) (14.17, 1.96), height 1.16
- b3ns nightstand at (11.67, 2.20) rot 90 p {"w":0.45} → footprint (11.47, 2.42) (11.47, 1.98) (11.87, 1.98) (11.87, 2.42), height 0.52
- b3ns2 nightstand at (11.67, -0.04) rot 90 p {"w":0.45} → footprint (11.47, 0.18) (11.47, -0.26) (11.87, -0.26) (11.87, 0.18), height 0.52
- b3lamp1 tableLamp at (11.67, 2.20) rot 0 y 1.42 → footprint (11.57, 2.10) (11.77, 2.10) (11.77, 2.30) (11.57, 2.30), height 0.55
- b3lamp2 tableLamp at (11.67, -0.04) rot 0 y 1.42 → footprint (11.57, -0.14) (11.77, -0.14) (11.77, 0.06) (11.57, 0.06), height 0.55
- b3dresser dresser at (13.90, -0.90) rot 0 → footprint (13.15, -1.14) (14.65, -1.14) (14.65, -0.66) (13.15, -0.66), height 0.78
- bvan vanity at (13.80, -3.55) rot 0 p {"len":1.2,"sinks":1,"mirror":false} → footprint (13.20, -3.82) (14.40, -3.82) (14.40, -3.29) (13.20, -3.29), height 0.90
- bshower shower at (13.70, -1.75) rot 180 p {"w":1,"d":0.9} → footprint (14.20, -1.30) (13.20, -1.30) (13.20, -2.21) (14.20, -2.21), height 2.13
- btoilet toilet at (14.60, -1.65) rot 180 → footprint (14.79, -1.30) (14.41, -1.30) (14.41, -1.96) (14.79, -1.96), height 0.95

## Lint violations now (2)
- [blocks-door] ptub (tub at -8.70, -4.20) stands in the 0.85 m clearance of opening 'd-closet' on wall 'i-l-div' (opening centre at -7.40, -3.60, 0.90 m wide); move it away from the doorway
- [blocks-door] bshower (shower at 13.70, -1.71) stands in the 0.85 m clearance of door 'd-bath2' on wall 'i-e-bath' (opening centre at 12.40, -2.60, 0.80 m wide); move it away from the doorway
