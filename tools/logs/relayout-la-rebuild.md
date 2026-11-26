# Relayout la-rebuild: lint 17 → 5

## Great Room (living) — ACCEPTED

lint (home) 17 → 15; this room 2 → 0; walkable 0.397 → 0.382; 13 candidates in 9503 ms

- settled fixed lfire (fireplace): turned to face the room, back on wall 'i-hall-w'
- added dtable2: a dining table for the 4 dining chairs

Before:

### Great Room (level main) — map x 3.00..10.35, z -3.80..3.60; column ticks at whole metres (last digit of x shown)
```
      3    4    5    6    7    8    9    0 
      |    |    |    |    |    |    |    | 
 -3.7                                      
 -3.5 ###############DDDDDDDDDD####WWWW####
 -3.3 ###############DDDDDDDDDD####WWWW####
 -3.1  ##aaa.....................#  tttt#pp
 -2.9  ##aaa.....................#  tttt#pp
 -2.7  ##aaa.....................#  tttt#pp
 -2.5  ##aaa.....................#      #pp
 -2.3  ##aaa.....................#   sss#pp
 -2.1  ##aaa.....................#      #pp
 -1.9  ##aaa...bbbbb.............#      #  
 -1.7  ##aaa...bbbbb...........nn#      D  
 -1.5  ##aaa...bbbbb...........nn#      D  
 -1.3  ##aaa...bbbbb.cc..........#rrrrrrD  
 -1.1  ##aaa...bbbbbjjjjjjjjjjjjj#rrrrrrD  
 -0.9  ##aaa...bbbbbjjjjjjjjjjjjj########  
 -0.7  ##aaa...bbbbbjjjjjlllllljj.......#  
 -0.5  ##aaa...bbbbbjjjjjlllllljj.......#  
 -0.3  ##aaa...bbbbbjjjjjlllllljj.......#  
 -0.1  ##aaa...bbbbbjjjjjjjjjjjjj.......#  
  0.1  ##aaa...bbbbbjjjjjjjjjjjjjmmm....#  
  0.3  ##aaa...bbbbbjjjjjjjjjjjjjmmm....#  
  0.5  ##aaa........kkkkkkkkkkkkkmmm....#  
  0.7  ##aaa........kkkkkkkkkkkkkmmm....#  
  0.9  ##aaa........kkkkkkkkkkkkkmmm....#  
  1.1  ##aaa.ff...ggkkkkkkkkkkkkkmmm....#  
  1.3  ##....ff...ggkkkkkkkkkkkkkmmm....#  
  1.5  ##....ff...gg.............mmm....#  
  1.7  DD........................mmm....#  
  1.9  DD........................mmm....#  
  2.1  DD...............................#  
  2.3  DD...............................#  
  2.5  ##....hh...ii....................#qq
  2.7  ##....hh...ii................ooo.#qq
  2.9  ##....hh...ii................ooo.#  
  3.1 #####WWWWWW#WWWWWW#WWWWWW##DDDDD#####
  3.3 #####WWWWWW#WWWWWW#WWWWWW##DDDDD#####
  3.5                     uuuuuuu          
```
legend: a=krun(kitchenRun), b=kisl(island), c=ks1(barStool), d=ks2(barStool), e=ks3(barStool), f=dc1(diningChair), g=dc2(diningChair), h=dc3(diningChair), i=dc4(diningChair), j=lrug(rug), k=lsofa(sofa), l=lct(coffeeTable), m=lfire(fireplace), n=flamp(floorLamp), o=lplant(plantPot), p=hdesk(desk), q=hplant(plantPot), r=bvan(vanity), s=btoilet(toilet), t=bshower(shower), u=furn1(planterUrn)

After:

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

## Bedroom (bed) — ACCEPTED

lint (home) 15 → 15; this room 0 → 0; walkable 0.409 → 0.436; 11 candidates in 1693 ms


Before:

### Bedroom (level main) — map x 11.35..16.14, z -2.40..3.60; column ticks at whole metres (last digit of x shown)
```
         2    3    4    5    6
         |    |    |    |    |
 -2.3     ##kkkkkkkk     ll## 
 -2.1  ###################### 
 -1.9  ##c##.bbbbbbbbbdd...## 
 -1.7  ##e##.bbbbbbbbbff...## 
 -1.5  ##.##.bbbbbbbbb.....## 
 -1.3  ##.##.bbbbbbbbb.....## 
 -1.1  ##.##.bbbbbbbbb.....## 
 -0.9  #####.bbbbbbbbb.....## 
 -0.7  ##.##.bbbbbbbbb.....## 
 -0.5  ##....bbbbbbbbb.....## 
 -0.3  ##....bbbbbbbbb.....## 
 -0.1  DD..hhhhhhhhhhhh....## 
  0.1  DD..hhhhhhhhhhhh....## 
  0.3  DD..hhhhhhhhhhhh....WW 
  0.5  DD..hhhhhhhhhhhh....WW 
  0.7  ##..hhhhhhhhhhhh....WW 
  0.9  ##..hhhhhhhhhhhh....WW 
  1.1  ##..hhhhhhhhhhhh....WW 
  1.3 a##gghhhhhhhhhhhh....WW 
  1.5 a##gghhhhhhhhhhhh....## 
  1.7 a##gghhhhhhhhhhhh....## 
  1.9 a##gghhhhhhhhhhhh....## 
  2.1 a##gg................## 
  2.3 a##gg..............jj## 
  2.5 a##gg.iiiiii.......jj## 
  2.7  ##...iiiiii.......jj## 
  2.9  ##..................## 
  3.1 ######WWWWWWWWWWWW##### 
  3.3 ######WWWWWWWWWWWW##### 
  3.5                         
```
legend: a=hbench(bench), b=bbed(bed), c=bns1(nightstand), d=bns2(nightstand), e=blamp1(tableLamp), f=blamp2(tableLamp), g=bdresser(dresser), h=brug(rug), i=bbench(bench), j=bplant(plantPot), k=mdresser(dresser), l=mplant(plantPot)

After:

### Bedroom (level main) — map x 11.35..16.14, z -2.40..3.60; column ticks at whole metres (last digit of x shown)
```
         2    3    4    5    6
         |    |    |    |    |
 -2.3     ##kkkkkkkk     ll## 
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
legend: a=hbench(bench), b=bbed(bed), c=bns1(nightstand), d=bns2(nightstand), e=blamp1(tableLamp), f=blamp2(tableLamp), g=bdresser(dresser), h=brug(rug), i=bbench(bench), j=bplant(plantPot), k=mdresser(dresser), l=mplant(plantPot)

## Master Bedroom (bed) — ACCEPTED

lint (home) 15 → 5; this room 10 → 0; walkable 0.275 → 0.29; 1 candidates in 362 ms

- mbed: king → queen, a king bed cannot keep the doors and windows clear anywhere in this room
- mns1: narrowed to 0.36 m to fit beside the bed
- dropped mns2 (nightstand): no sensible place
- dropped mbench (bench): no sensible place
- dropped mchair (model:lounge_chair): no sensible place

Before:

### Master Bedroom (level main) — map x 12.01..16.14, z -6.55..-1.60; column ticks at whole metres (last digit of x shown)
```
      2    3    4    5    6
      |    |    |    |    |
 -6.5      fffffffffff     
 -6.3  ########WWWWWWW#### 
 -6.1  ########WWWWWWW#### 
 -5.9  ##gigfffffffffhj.## 
 -5.7  DDgggfffffffffhh.## 
 -5.5  DD..fffffffffff..## 
 -5.3  DD..fffffffffff..## 
 -5.1  DD..fffffffffff..## 
 -4.9  DD..fffffffffff..## 
 -4.7  DD.lllllllllllll.WW 
 -4.5  DD.lllllllllllll.WW 
 -4.3  DD.lllllllllllll.WW 
 -4.1  DD.lllmmmmmmllll.WW 
 -3.9  ##.lllmmmmmmllll.WW 
 -3.7  ##.lllllllllllll.WW 
 -3.5 ###.lllllllllllll.WW 
 -3.3 ###.lllllllllllll.WW 
 -3.1  DD.lllllllllllll.## 
 -2.9  DD.lllllllllllll.## 
 -2.7  DD.llllllllllllnn## 
 -2.5  DDkllllllllllllnn## 
 -2.3  ##kkkkkkk......nn## 
 -2.1 #################### 
 -1.9  ##bdbaaaaaaaaaec ## 
 -1.7  ##bbbaaaaaaaaacc ## 
```
legend: a=bbed(bed), b=bns1(nightstand), c=bns2(nightstand), d=blamp1(tableLamp), e=blamp2(tableLamp), f=mbed(bed), g=mns1(nightstand), h=mns2(nightstand), i=mlamp1(tableLamp), j=mlamp2(tableLamp), k=mdresser(dresser), l=mrug(rug), m=mbench(bench), n=mplant(plantPot)

After:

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
