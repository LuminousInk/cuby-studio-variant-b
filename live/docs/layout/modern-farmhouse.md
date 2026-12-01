# Layout brief: Modern Farmhouse (modern-farmhouse)

World plan coordinates in metres (x → east/right, z → south/front). Heights are absolute unless stated.

## Level 'main' (Main level), floor at y = 0.45, flat ceiling 2.90 m above the floor

### Rooms
- foyer "Foyer" (entry, vaulted): x -3.40..3.40, z 0.00..2.80; polygon (-3.40, 0.00) (3.40, 0.00) (3.40, 2.80) (-3.40, 2.80)
- great "Great Room" (living): x -3.40..3.40, z -5.70..0.00; polygon (-3.40, -5.70) (3.40, -5.70) (3.40, -4.00) (3.40, 0.00) (-3.40, 0.00) (-3.40, -4.50)
- dining "Dining" (dining): x -3.40..3.40, z -10.00..-5.70; polygon (-3.40, -10.00) (3.40, -10.00) (3.40, -5.70) (-3.40, -5.70)
- kitchen "Kitchen" (kitchen): x 3.40..7.00, z -10.00..-4.00; polygon (3.40, -10.00) (7.00, -10.00) (7.00, -9.00) (7.00, -4.00) (3.40, -4.00) (3.40, -5.70)
- bed4 "Bedroom 4" (bed): x 3.40..7.00, z -4.00..0.00; polygon (3.40, -4.00) (7.00, -4.00) (7.00, 0.00) (3.40, 0.00)
- bed2 "Bedroom 2" (bed): x -11.00..-7.20, z -4.50..0.00; polygon (-11.00, -4.50) (-7.20, -4.50) (-7.20, 0.00) (-11.00, 0.00)
- bed3 "Bedroom 3" (bed): x -7.20..-3.40, z -4.50..0.00; polygon (-7.20, -4.50) (-3.40, -4.50) (-3.40, 0.00) (-7.20, 0.00)
- hall "Hall" (hall): x -11.00..-3.40, z -5.70..-4.50; polygon (-11.00, -5.70) (-6.40, -5.70) (-3.40, -5.70) (-3.40, -4.50) (-11.00, -4.50)
- primary "Primary Suite" (bed): x -11.00..-6.40, z -10.00..-5.70; polygon (-11.00, -10.00) (-6.40, -10.00) (-6.40, -7.60) (-6.40, -5.70) (-11.00, -5.70)
- primary-bath "Primary Bath" (bath): x -6.40..-3.40, z -10.00..-7.60; polygon (-6.40, -10.00) (-3.40, -10.00) (-3.40, -7.60) (-6.40, -7.60)
- bath "Hall Bath" (bath): x -6.40..-3.40, z -7.60..-5.70; polygon (-6.40, -7.60) (-3.40, -7.60) (-3.40, -5.70) (-6.40, -5.70)
- garage "Garage" (garage): x 7.00..14.00, z -9.00..0.00; polygon (7.00, -9.00) (14.00, -9.00) (14.00, 0.00) (7.00, 0.00) (7.00, -4.00)

### Walls (centre lines; faces are ± thickness/2) and openings
- porch-bed2: porchWest (-11.00, 0.00) → bedSplit (-7.20, 0.00), length 3.80, thickness 0.32, exterior
  - window bed2-front: centre (-8.80, 0.00), spans (-9.60, 0.00)–(-8.00, 0.00), sill 0.60, head 2.50 above floor
- porch-bed3: bedSplit (-7.20, 0.00) → foyerWest (-3.40, 0.00), length 3.80, thickness 0.32, exterior
  - window bed3-front: centre (-5.40, 0.00), spans (-6.20, 0.00)–(-4.60, 0.00), sill 0.60, head 2.50 above floor
- entry-return-west: foyerWest (-3.40, 0.00) → entryWest (-3.40, 2.80), length 2.80, thickness 0.32, exterior
- entry-gable: entryWest (-3.40, 2.80) → entryEast (3.40, 2.80), length 6.80, thickness 0.32, exterior
  - door entry: centre (0.00, 2.80), spans (-0.90, 2.80)–(0.90, 2.80), sill 0.00, head 2.40 above floor
  - window entry-west: centre (-2.25, 2.80), spans (-2.85, 2.80)–(-1.65, 2.80), sill 0.40, head 2.40 above floor
  - window entry-east: centre (2.25, 2.80), spans (1.65, 2.80)–(2.85, 2.80), sill 0.40, head 2.40 above floor
  - window entry-clerestory: centre (0.00, 2.80), spans (-0.75, 2.80)–(0.75, 2.80), sill 2.95, head 3.90 above floor
- entry-return-east: entryEast (3.40, 2.80) → foyerEast (3.40, 0.00), length 2.80, thickness 0.32, exterior
- bed4-front: foyerEast (3.40, 0.00) → garageFront (7.00, 0.00), length 3.60, thickness 0.32, exterior
  - window bed4-window: centre (5.00, 0.00), spans (4.20, 0.00)–(5.80, 0.00), sill 0.80, head 2.40 above floor
- garage-front: garageFront (7.00, 0.00) → garageFrontEast (14.00, 0.00), length 7.00, thickness 0.32, exterior
  - garage garage-door: centre (10.50, 0.00), spans (8.00, 0.00)–(13.00, 0.00), sill 0.00, head 2.30 above floor
- garage-east: garageFrontEast (14.00, 0.00) → garageRearEast (14.00, -9.00), length 9.00, thickness 0.32, exterior
  - window garage-window: centre (14.00, -4.50), spans (14.00, -3.90)–(14.00, -5.10), sill 1.10, head 2.20 above floor
- garage-rear: garageRearEast (14.00, -9.00) → garageRear (7.00, -9.00), length 7.00, thickness 0.32, exterior
- kitchen-return: garageRear (7.00, -9.00) → kitchenRearEast (7.00, -10.00), length 1.00, thickness 0.32, exterior
- kitchen-rear: kitchenRearEast (7.00, -10.00) → kitchenRearWest (3.40, -10.00), length 3.60, thickness 0.32, exterior
  - window kitchen-window: centre (4.50, -10.00), spans (5.40, -10.00)–(3.60, -10.00), sill 1.24, head 2.18 above floor
- dining-rear: kitchenRearWest (3.40, -10.00) → diningRearWest (-3.40, -10.00), length 6.80, thickness 0.32, exterior
  - slider rear-slider: centre (0.00, -10.00), spans (1.50, -10.00)–(-1.50, -10.00), sill 0.00, head 2.30 above floor
- bath-rear: diningRearWest (-3.40, -10.00) → primaryBathRear (-6.40, -10.00), length 3.00, thickness 0.32, exterior
- primary-rear: primaryBathRear (-6.40, -10.00) → primaryRearWest (-11.00, -10.00), length 4.60, thickness 0.32, exterior
  - window primary-rear-window: centre (-8.00, -10.00), spans (-7.20, -10.00)–(-8.80, -10.00), sill 0.90, head 2.30 above floor
- primary-west: primaryRearWest (-11.00, -10.00) → hallRearWest (-11.00, -5.70), length 4.30, thickness 0.32, exterior
  - window primary-west-window: centre (-11.00, -7.40), spans (-11.00, -8.10)–(-11.00, -6.70), sill 1.12, head 2.30 above floor
- hall-west: hallRearWest (-11.00, -5.70) → hallFrontWest (-11.00, -4.50), length 1.20, thickness 0.32, exterior
  - window attic-west-window: centre (-11.00, -5.09), spans (-11.00, -5.52)–(-11.00, -4.66), sill 3.40, head 4.40 above floor
- bed2-west: hallFrontWest (-11.00, -4.50) → porchWest (-11.00, 0.00), length 4.50, thickness 0.32, exterior
  - window bed2-west-window: centre (-11.00, -2.60), spans (-11.00, -3.30)–(-11.00, -1.90), sill 0.90, head 2.30 above floor
- bed3-living: hallFrontEast (-3.40, -4.50) → foyerWest (-3.40, 0.00), length 4.50, thickness 0.32
- hall-living: hallRearEast (-3.40, -5.70) → hallFrontEast (-3.40, -4.50), length 1.20, thickness 0.32
  - opening west-hall: centre (-3.40, -5.10), spans (-3.40, -5.60)–(-3.40, -4.60), sill 0.00, head 2.10 above floor
- bath-dining~a: diningRearWest (-3.40, -10.00) → bathSplitEast (-3.40, -7.60), length 2.40, thickness 0.32
- bath-dining~b: bathSplitEast (-3.40, -7.60) → hallRearEast (-3.40, -5.70), length 1.90, thickness 0.32
- hall-bed2: hallFrontWest (-11.00, -4.50) → hallFrontSplit (-7.20, -4.50), length 3.80, thickness 0.12
  - door bed2-door: centre (-9.00, -4.50), spans (-9.43, -4.50)–(-8.57, -4.50), sill 0.00, head 2.10 above floor
- hall-bed3: hallFrontSplit (-7.20, -4.50) → hallFrontEast (-3.40, -4.50), length 3.80, thickness 0.12
  - door bed3-door: centre (-5.00, -4.50), spans (-5.42, -4.50)–(-4.57, -4.50), sill 0.00, head 2.10 above floor
- hall-primary: hallRearWest (-11.00, -5.70) → hallBath (-6.40, -5.70), length 4.60, thickness 0.12
  - door primary-door: centre (-9.00, -5.70), spans (-9.43, -5.70)–(-8.57, -5.70), sill 0.00, head 2.10 above floor
- hall-bath: hallBath (-6.40, -5.70) → hallRearEast (-3.40, -5.70), length 3.00, thickness 0.12
  - door hall-bath-door: centre (-4.05, -5.70), spans (-4.45, -5.70)–(-3.65, -5.70), sill 0.00, head 2.10 above floor
- bed-primary-bath: bathSplitWest (-6.40, -7.60) → primaryBathRear (-6.40, -10.00), length 2.40, thickness 0.12
  - door primary-bath-door: centre (-6.40, -9.00), spans (-6.40, -8.60)–(-6.40, -9.40), sill 0.00, head 2.10 above floor
- bed-hall-bath: hallBath (-6.40, -5.70) → bathSplitWest (-6.40, -7.60), length 1.90, thickness 0.12
- bath-divider: bathSplitWest (-6.40, -7.60) → bathSplitEast (-3.40, -7.60), length 3.00, thickness 0.12
- bed4-living: bed4RearWest (3.40, -4.00) → foyerEast (3.40, 0.00), length 4.00, thickness 0.32
  - door bed4-door: centre (3.40, -1.00), spans (3.40, -1.42)–(3.40, -0.58), sill 0.00, head 2.10 above floor
- bed4-kitchen: bed4RearWest (3.40, -4.00) → bed4RearEast (7.00, -4.00), length 3.60, thickness 0.12
- garage-kitchen: bed4RearEast (7.00, -4.00) → garageRear (7.00, -9.00), length 5.00, thickness 0.32, exterior
  - door garage-access: centre (7.00, -5.00), spans (7.00, -4.55)–(7.00, -5.45), sill 0.00, head 2.10 above floor
- garage-bedroom: garageFront (7.00, 0.00) → bed4RearEast (7.00, -4.00), length 4.00, thickness 0.32, exterior

## Platforms (decks / terraces)
- porch-deck: top y 0.43, polygon (-10.90, 0.12) (-3.48, 0.12) (-3.48, 2.55) (-10.90, 2.55)
- entry-stoop: top y 0.43, polygon (-1.12, 2.69) (1.12, 2.69) (1.12, 3.60) (-1.12, 3.60)
- dining-landing: top y 0.43, polygon (-1.85, -12.03) (1.85, -12.03) (1.85, -9.86) (-1.85, -9.86)

## Room maps (20 cm cells; # wall, D door/opening, W window, letters = furniture (see legend), . open floor; x across, z down)

### Foyer (level main) — map x -3.80..3.80, z -0.40..3.20; column ticks at whole metres (last digit of x shown)
```
          3    2    1    0    1    2    3
          |    |    |    |    |    |    |
 -0.3  ##                                ##
 -0.1 ###                                ###
  0.1 ###bb..............................###
  0.3  ##bb..............................##
  0.5  ##bb..............................##
  0.7  ##aa..............................##
  0.9  ##aa..............................##
  1.1  ##aa..............................##
  1.3  ##aa..............................##
  1.5  ##aa..............................##
  1.7  ##aa..............................##
  1.9  ##aa..............................##
  2.1  ##................................##
  2.3  ##................................##
  2.5  ##................................##
  2.7  ####WWWWWW###DDDDDDDDD####WWWWWW####
  2.9  ####WWWWWW###DDDDDDDDD####WWWWWW####
  3.1
```
legend: a=foyer-console(mediaConsole), b=foyer-plant(plantPot)

### Great Room (level main) — map x -3.80..3.80, z -6.10..0.40; column ticks at whole metres (last digit of x shown)
```
          3    2    1    0    1    2    3
          |    |    |    |    |    |    |
 -6.0  ##
 -5.8  ##
 -5.6 D##.................................
 -5.4  DD.................................
 -5.2  DD.................................
 -5.0  DD.................................
 -4.8  DD.............................ee..
 -4.6  DD.............................ee..
 -4.4 ###..................dd.............
 -4.2  ##................ddddd............
 -4.0  ##.................dddd...........###
 -3.8  ##.................dddd...........##
 -3.6  ##ggg.............addddaaaaaaaaa..##
 -3.4 h##ggg.............aaaaaaaaaaaaaa..##
 -3.2 h##ggg.............aaaaaaaaaaaaaa..##
 -3.0  ##ggg.............aaaaaaaaaaaaaa..##i
 -2.8  ##ggg.............aaaaaaaaaaaaaa..##i
 -2.6  ##ggg.............aaaaccccaaaaaa..##i
 -2.4  ##ggg.............aaaaccccaaaaaa..##i
 -2.2  ##................aaaaccccaaaaaa..##i
 -2.0  ##................aaaaccccaaaaaa..##
 -1.8  ##................aaaaccccaaaaaa..##
 -1.6  ##................aaaaaaaaaaaaaa..##
 -1.4  ##.ff.............aaaaaaaaaaaaaa..DD
 -1.2  ##.ff.............aaaaaaaaaaaaaa..DD
 -1.0  ##.ff.............................DD
 -0.8  ##................................DD
 -0.6  ##................................DD
 -0.4  ##................................##
 -0.2  ##................................##
  0.0 ###                                ###
  0.2  ##bb                              ##
  0.4  ##bb                              ##
```
legend: a=great-rug(rug), b=foyer-plant(plantPot), c=great-coffee(coffeeTable), d=great-chair(armchair), e=great-lamp(floorLamp), f=great-plant(plantPot), g=great-fireplace(fireplace), h=bed3-ns(nightstand), i=bed4-dresser(dresser)

### Dining (level main) — map x -3.80..3.80, z -10.40..-5.30; column ticks at whole metres (last digit of x shown)
```
          3    2    1    0    1    2    3
          |    |    |    |    |    |    |
-10.3
-10.1 ###########DDDDDDDDDDDDDDD###########W
 -9.9 ###########DDDDDDDDDDDDDDD###########W
 -9.7  ##.................................jj
 -9.5  ##.................................jj
 -9.3  ##.................................jj
 -9.1  ##.................................
 -8.9 k##........aaaaaaaaaaaaaaaa.........
 -8.7 k##........aaaaaaaaaaaaaaaa.........
 -8.5 k##ii......aaaaeeeaagggaaaa.........
 -8.3 k##ii......aaaaeeeaagggaaaa.........
 -8.1 k##ii......aaabbbbbbbbbbaaa.........
 -7.9 k##ii......adddbbbbbbbbccca.........
 -7.7  ##ii......adddbbbbbbbbccca.........
 -7.5 ###ii......aaabbbbbbbbbbaaa.........
 -7.3  ##ii......aaabfffbbhhhbaaa.........
 -7.1  ##ii......aaaafffaahhhaaaa.........
 -6.9  ##........aaaaaaaaaaaaaaaa.........
 -6.7  ##........aaaaaaaaaaaaaaaa.........
 -6.5  ##........aaaaaaaaaaaaaaaa.........
 -6.3  ##.................................
 -6.1  ##.................................
 -5.9  ##.................................
 -5.7 D##
 -5.5  ##
 -5.3  DD
```
legend: a=dining-rug(rug), b=dining-table(diningTable), c=dining-ch1(diningChair), d=dining-ch2(diningChair), e=dining-ch3(diningChair), f=dining-ch4(diningChair), g=dining-ch5(diningChair), h=dining-ch6(diningChair), i=dining-sideboard(mediaConsole), j=kitchen-run(kitchenRun), k=primary-shower(shower)

### Kitchen (level main) — map x 3.00..7.40, z -10.40..-3.60; column ticks at whole metres (last digit of x shown)
```
      3    4    5    6    7
      |    |    |    |    |
-10.3
-10.1 ###WWWWWWWWW#########
 -9.9 ###WWWWWWWWW#########
 -9.7   aaaaaaaaaaaabbbbb##
 -9.5   aaaaaaaaaaaabbbbb##
 -9.3   aaaaaaaaaaaabbbbb##
 -9.1   .................###
 -8.9   .................###
 -8.7   .................##
 -8.5   .................##
 -8.3   .................##
 -8.1   .................##
 -7.9   .................##
 -7.7   ...cccccccccccc..##
 -7.5   ...cccccccccccc..##
 -7.3   ...cccccccccccc..##
 -7.1   ...cccccccccccc..##
 -6.9   ...cccccccccccc..##
 -6.7   .....d..ee..ff...##
 -6.5   .................##
 -6.3   .................##
 -6.1   .................##
 -5.9   .................##
 -5.7   .................##
 -5.5   .................##
 -5.3   .................DD
 -5.1   .................DD
 -4.9   .................DD
 -4.7   .................DD
 -4.5   .................##
 -4.3   .................##
 -4.1  ####################
 -3.9  ####################
 -3.7  ##     gg         ##
```
legend: a=kitchen-run(kitchenRun), b=kitchen-fridge(fridge), c=kitchen-island(island), d=kitchen-stool1(barStool), e=kitchen-stool2(barStool), f=kitchen-stool3(barStool), g=bed4-ns(nightstand)

### Bedroom 4 (level main) — map x 3.00..7.40, z -4.40..0.40; column ticks at whole metres (last digit of x shown)
```
      3    4    5    6    7
      |    |    |    |    |
 -4.3                    ##
 -4.1  ##                ##
 -3.9  ####################
 -3.7  ##.....cc.........##
 -3.5  ##................##
 -3.3  ##.......bbbbbbbbb##
 -3.1  ##dd.....bbbbbbbbb##
 -2.9  ##dd..aaabbbbbbbbb##
 -2.7  ##dd..aaabbbbbbbbb##
 -2.5  ##dd..aaabbbbbbbbb##
 -2.3  ##dd..aaabbbbbbbbb##
 -2.1  ##....aaabbbbbbbbb##
 -1.9  ##....aaabbbbbbbbb##
 -1.7  ##....aaabbbbbbbbb##
 -1.5  ##....aaabbbbbbbbb##
 -1.3  DD....aaabbbbbbbbb##
 -1.1  DD....aaaaaaaaaaaa##
 -0.9  DD................##
 -0.7  DD................##
 -0.5  ##................##
 -0.3  ##................##
 -0.1  #####WWWWWWWW########
  0.1  #####WWWWWWWW########
  0.3  ##
  0.5  ##
```
legend: a=bed4-rug(rug), b=bed4-bed(bed), c=bed4-ns(nightstand), d=bed4-dresser(dresser)

### Bedroom 2 (level main) — map x -11.40..-6.80, z -4.90..0.40; column ticks at whole metres (last digit of x shown)
```
        1    0    9    8    7
        |    |    |    |    |
 -4.8  WW
 -4.6  ##
 -4.4  #########DDDD#########
 -4.2  ##..................
 -4.0  ##..................
 -3.8  ##....aaaaaaaaaa....
 -3.6  ##....aaaaaaaaaa....
 -3.4  ##bbbbbbbbbbbbaa....
 -3.2  WWbbbbbbbbbbbbaa....
 -3.0  WWbbbbbbbbbbbbaa....
 -2.8  WWbbbbbbbbbbbbaa....
 -2.6  WWbbbbbbbbbbbbaa....
 -2.4  WWbbbbbbbbbbbbaa....
 -2.2  WWbbbbbbbbbbbbaa....
 -2.0  WWbbbbbbbbbbbbaa....
 -1.8  ##bbbbbbbbbbbbaa....
 -1.6  ##....aaaaaaaaaa....
 -1.4  ##dd..aaaaaaaaaa....
 -1.2  ##dd................
 -1.0  ##dd..............cc
 -0.8  ##dd..............cc
 -0.6  ##dd................
 -0.4  ##..................
 -0.2  ##..................
  0.0  ########WWWWWWWW######
  0.2  ##
  0.4
```
legend: a=bed2-rug(rug), b=bed2-bed(bed), c=bed2-ns(nightstand), d=bed2-dresser(dresser)

### Bedroom 3 (level main) — map x -7.60..-3.00, z -4.90..0.40; column ticks at whole metres (last digit of x shown)
```
         7    6    5    4
         |    |    |    |
 -4.8                     DD
 -4.6                     DD
 -4.4 ###########DDDD#######
 -4.2   ...ggggg..........##
 -4.0   ...ggggg..........##
 -3.8   ..................##
 -3.6   ..................##c
 -3.4   ................ff##c
 -3.2   ...aaaaaaaaaaa..ff##c
 -3.0   ...aaaaaaaaaaa....##c
 -2.8   ...aaeeeeeeeeeee..##c
 -2.6   ...aaeeeeeeeeeee..##c
 -2.4   ...aaeeeeeeeeeee..##c
 -2.2   ...aaeeeeeeeeeee..##
 -2.0   ...aaeeeeeeeeeee..##
 -1.8   ...aaeeeeeeeeeee..##
 -1.6   ...aaeeeeeeeeeee..##
 -1.4   ...aaeeeeeeeeeee..##
 -1.2   ...aaeeeeeeeeeee..##
 -1.0 dd...aaaaaaaaaaa....##
 -0.8 dd...aaaaaaaaaaa....##
 -0.6   ..................##
 -0.4   ..................##
 -0.2   ..................##
  0.0 #######WWWWWWWW#######
  0.2                     ##b
  0.4            hhhhhhh  ##b
```
legend: a=bed3-rug(rug), b=foyer-plant(plantPot), c=great-fireplace(fireplace), d=bed2-ns(nightstand), e=bed3-bed(bed), f=bed3-ns(nightstand), g=bed3-dresser(dresser), h=porch-planter(planterUrn)

### Hall (level main) — map x -11.40..-3.00, z -6.10..-4.10; column ticks at whole metres (last digit of x shown)
```
        1    0    9    8    7    6    5    4
        |    |    |    |    |    |    |    |
 -6.0  ##                   aa#ccccc         ##
 -5.8  ##                     #              ##
 -5.6  #########DDDD#####################DDDD##
 -5.4  WW....................................DD
 -5.2  WW....................................DD
 -5.0  WW....................................DD
 -4.8  WW....................................DD
 -4.6  ##....................................DD
 -4.4  #########DDDD################DDDD#######
 -4.2  ##                     bbbbb          ##
 -4.0  ##                     bbbbb          ##
```
legend: a=primary-plant(plantPot), b=bed3-dresser(dresser), c=hall-shower(shower)

### Primary Suite (level main) — map x -11.40..-6.00, z -10.40..-5.30; column ticks at whole metres (last digit of x shown)
```
        1    0    9    8    7
        |    |    |    |    |
-10.3
-10.1  ############WWWWWWWW######
 -9.9  ############WWWWWWWW######
 -9.7  ##fdaaaaaaagggggg......#
 -9.5  ##fdaaaaaaagggggg......#
 -9.3  ##..aaaaaaaaaaaaa......D
 -9.1  ##..bbbbbbbbbbbaa......D
 -8.9  ##..bbbbbbbbbbbaa......D
 -8.7  ##..bbbbbbbbbbbaa......D
 -8.5  ##..bbbbbbbbbbbaa......#
 -8.3  ##..bbbbbbbbbbbaa......#
 -8.1  WW..bbbbbbbbbbbaa......#
 -7.9  WW..bbbbbbbbbbbaa......#
 -7.7  WW..bbbbbbbbbbbaa......#
 -7.5  WW..bbbbbbbbbbbaa......###
 -7.3  WW..bbbbbbbbbbbaa......#ii
 -7.1  WWccaaaaaaaaaaaaa......#ii
 -6.9  WWecaaaaaaaaaaaaa......#ii
 -6.7  ##cc...................#ii
 -6.5  ##.....................#ii
 -6.3  ##...................hh#ii
 -6.1  ##...................hh#ii
 -5.9  ##...................hh#ii
 -5.7  #########DDDD#############
 -5.5  WW
 -5.3  WW
```
legend: a=primary-rug(rug), b=primary-bed(bed), c=primary-ns1(nightstand), d=primary-ns2(nightstand), e=primary-lamp1(tableLamp), f=primary-lamp2(tableLamp), g=primary-dresser(dresser), h=primary-plant(plantPot), i=hall-shower(shower), j=design-curtain-primary-rear-window(curtain)

### Primary Bath (level main) — map x -6.80..-3.00, z -10.40..-7.20; column ticks at whole metres (last digit of x shown)
```
          6    5    4    3
          |    |    |    |
-10.3
-10.1 ####################
 -9.9 ####################
 -9.7   #....bbbbbbbb.##
 -9.5   #....bbbbbbbb.##
 -9.3   D....bbbbbbbb.##
 -9.1   D.............##
 -8.9   D.........cccc##
 -8.7   D.........cccc##
 -8.5   #.........cccc##aa
 -8.3   #.........cccc##aa
 -8.1   #..dd.....cccc##aa
 -7.9   #..dd.....cccc##aa
 -7.7   #..dd.........##aa
 -7.5   ################aa
 -7.3   #ffff ggeeeee ##aa
 -7.1   #ffff ggeeeee ##aa
```
legend: a=dining-sideboard(mediaConsole), b=primary-vanity(vanity), c=primary-shower(shower), d=primary-toilet(toilet), e=hall-vanity(vanity), f=hall-shower(shower), g=hall-toilet(toilet)

### Hall Bath (level main) — map x -6.80..-3.00, z -8.00..-5.30; column ticks at whole metres (last digit of x shown)
```
          6    5    4    3
          |    |    |    |
 -7.9   #  dd     cccc##aa
 -7.7   #  dd         ##aa
 -7.5   ################aa
 -7.3   #ffff.ggeeeee.##aa
 -7.1   #ffff.ggeeeee.##aa
 -6.9   #ffff.........##
 -6.7   #ffff.........##
 -6.5   #ffff.........##
 -6.3 b #ffff.........##
 -6.1 b #ffff.........##
 -5.9 b #ffff.........##
 -5.7 ############DDDD##
 -5.5                 ##
 -5.3                 DD
```
legend: a=dining-sideboard(mediaConsole), b=primary-plant(plantPot), c=primary-shower(shower), d=primary-toilet(toilet), e=hall-vanity(vanity), f=hall-shower(shower), g=hall-toilet(toilet)

### Garage (level main) — map x 6.60..14.40, z -9.40..0.40; column ticks at whole metres (last digit of x shown)
```
        7    8    9    0    1    2    3    4
        |    |    |    |    |    |    |    |
 -9.3 b##
 -9.1  #####################################
 -8.9  #####################################
 -8.7  ##.................................##
 -8.5  ##.................................##
 -8.3  ##.................................##
 -8.1  ##.................................##
 -7.9  ##...............................dd##
 -7.7  ##...............................dd##
 -7.5  ##...............................dd##
 -7.3  ##...............................dd##
 -7.1  ##...............................dd##
 -6.9  ##...............................dd##
 -6.7  ##...............................dd##
 -6.5  ##...............................dd##
 -6.3  ##.................................##
 -6.1  ##.................................##
 -5.9  ##.................................##
 -5.7  ##.................................##
 -5.5  ##.................................##
 -5.3  DD.................................##
 -5.1  DD.................................##
 -4.9  DD.................................WW
 -4.7  DD.................................WW
 -4.5  ##.................................WW
 -4.3  ##.................................WW
 -4.1 ###.................................WW
 -3.9 ###.................................WW
 -3.7  ##.................................##
 -3.5  ##.................................##
 -3.3 c##.................................##
 -3.1 c##.................................##
 -2.9 c##.................................##
 -2.7 c##.................................##
 -2.5 c##.................................##
 -2.3 c##.................................##
 -2.1 c##.................................##
 -1.9 c##.................................##
 -1.7 c##.................................##
 -1.5 c##.................................##
 -1.3 c##.................................##
 -1.1 a##.................................##
 -0.9  ##.................................##
 -0.7  ##.................................##
 -0.5  ##.................................##
 -0.3  ##.................................##
 -0.1 #######DDDDDDDDDDDDDDDDDDDDDDDDD######
  0.1 #######DDDDDDDDDDDDDDDDDDDDDDDDD######
  0.3
```
legend: a=bed4-rug(rug), b=kitchen-fridge(fridge), c=bed4-bed(bed), d=garage-shelves(shelving)

## Furniture now (world footprint corners and height)
- foyer-console mediaConsole at (-3.02, 1.27) rot 90 p {"len":1.35,"tv":false} → footprint (-3.23, 1.95) (-3.23, 0.60) (-2.82, 0.60) (-2.82, 1.95), height 0.50
- foyer-plant plantPot at (-2.95, 0.29) rot 90 p {"h":1.48,"model":"dc_pampas_plant","modelWidth":0.4,"modelDepth":0.37409400789379266,"modelHeight":1.0620739146035163} → footprint (-3.23, 0.54) (-3.23, 0.10) (-2.73, 0.10) (-2.73, 0.54), height 1.26
- foyer-light pendant at (0.00, 1.45) rot 0 y ceiling p {"style":"bell","drop":2.6,"dia":0.48,"finish":"plaster","colorTemperature":2650,"clearance":0.82} → footprint (-0.24, 1.21) (0.24, 1.21) (0.24, 1.69) (-0.24, 1.69), height 2.88
- great-sofa sectional at (2.58, -2.95) rot -90 p {"style":"track","len":2.58,"seats":3,"fabricFinish":"linen","model":"se_sectional_chaise","modelWidth":2.58,"modelDepth":1.18,"modelHeight":0.9}
- great-coffee coffeeTable at (1.21, -2.27) rot 90 p {"style":"plinth","shape":"round","len":0.95,"wid":0.95,"model":"tb_coffee_turned_wood","modelWidth":0.9500000000000001,"modelDepth":0.423046875,"modelHeight":0.42,"staging":3} → footprint (0.74, -1.80) (0.74, -2.74) (1.68, -2.74) (1.68, -1.80), height 0.36
- great-chair armchair at (0.60, -3.94) rot 18 p {"model":"se_chair_olive_oak","modelWidth":0.73,"modelDepth":0.79,"modelHeight":0.78} → footprint (0.05, -4.26) (0.86, -4.52) (1.15, -3.62) (0.34, -3.36), height 0.84
- great-rug rug at (1.45, -2.45) rot 0 p {"len":2.8,"wid":2.619,"model":"dc_rug_persian_8x10","modelWidth":2.8,"modelDepth":2.619,"modelHeight":0.0091} → footprint (0.05, -3.76) (2.85, -3.76) (2.85, -1.14) (0.05, -1.14), height 0.01
- great-art art at (3.24, -2.86) rot -90 y 1.57 p {"w":1.62,"h":0.76,"seed":22,"model":"dc_art_field","modelWidth":0.85,"modelDepth":0.043,"modelHeight":0.65} → footprint (3.24, -3.37) (3.24, -2.34) (3.21, -2.34) (3.21, -3.37), height 0.76
- great-lamp floorLamp at (2.83, -4.65) rot 0 p {"model":"dc_floor_tripod","modelWidth":0.422780759702725,"modelDepth":0.45,"modelHeight":1.606,"colorTemperature":2650} → footprint (2.64, -4.84) (3.02, -4.84) (3.02, -4.46) (2.64, -4.46), height 1.60
- great-plant plantPot at (-2.82, -1.18) rot 0 p {"h":1.62,"model":"dc_pampas_plant","modelWidth":0.48,"modelDepth":0.44891280947255113,"modelHeight":1.189} → footprint (-3.09, -1.48) (-2.61, -1.48) (-2.61, -0.96) (-3.09, -0.96), height 1.38
- great-fireplace fireplace at (-3.10, -2.95) rot 90 p {"len":1.45,"h":2.15} → footprint (-3.28, -2.22) (-3.28, -3.68) (-2.70, -3.68) (-2.70, -2.22), height 2.15
- dining-table diningTable at (0.00, -7.75) rot 0 p {"len":1.92,"wid":0.91,"legs":"four","model":"tb_dining_round_pedestal","modelWidth":0.91,"modelDepth":0.91,"modelHeight":0.75} → footprint (-0.96, -8.21) (0.96, -8.21) (0.96, -7.29) (-0.96, -7.29), height 0.75
- dining-ch1 diningChair at (1.07, -7.75) rot -90 p {"fabric":"main","model":"se_dining_padded_oak","modelWidth":0.48,"modelDepth":0.4474576271186441,"modelHeight":0.79} → footprint (1.35, -7.97) (1.35, -7.53) (0.86, -7.53) (0.86, -7.97), height 0.78
- dining-ch2 diningChair at (-1.07, -7.75) rot 90 p {"fabric":"main","model":"se_dining_padded_oak","modelWidth":0.48,"modelDepth":0.4474576271186441,"modelHeight":0.79} → footprint (-1.35, -7.53) (-1.35, -7.97) (-0.86, -7.97) (-0.86, -7.53), height 0.78
- dining-ch3 diningChair at (-0.48, -8.31) rot 0 p {"fabric":"main","model":"se_dining_padded_oak","modelWidth":0.48,"modelDepth":0.4474576271186441,"modelHeight":0.79} → footprint (-0.70, -8.60) (-0.26, -8.60) (-0.26, -8.11) (-0.70, -8.11), height 0.78
- dining-ch4 diningChair at (-0.48, -7.18) rot 180 p {"fabric":"main","model":"se_dining_padded_oak","modelWidth":0.48,"modelDepth":0.4474576271186441,"modelHeight":0.79} → footprint (-0.26, -6.90) (-0.70, -6.90) (-0.70, -7.39) (-0.26, -7.39), height 0.78
- dining-ch5 diningChair at (0.48, -8.31) rot 0 p {"fabric":"main","model":"se_dining_padded_oak","modelWidth":0.48,"modelDepth":0.4474576271186441,"modelHeight":0.79} → footprint (0.26, -8.60) (0.70, -8.60) (0.70, -8.11) (0.26, -8.11), height 0.78
- dining-ch6 diningChair at (0.48, -7.18) rot 180 p {"fabric":"main","model":"se_dining_padded_oak","modelWidth":0.48,"modelDepth":0.4474576271186441,"modelHeight":0.79} → footprint (0.70, -6.90) (0.26, -6.90) (0.26, -7.39) (0.70, -7.39), height 0.78
- dining-rug rug at (0.00, -7.75) rot 0 p {"len":3.1,"wid":2.5,"model":"dc_rug_persian_8x10","modelWidth":3.1,"modelDepth":2.5,"modelHeight":0.0091} → footprint (-1.55, -9.00) (1.55, -9.00) (1.55, -6.50) (-1.55, -6.50), height 0.01
- dining-light pendant at (0.00, -7.75) rot 0 y ceiling p {"style":"bell","dia":0.52,"drop":1.26,"finish":"plaster","colorTemperature":2650,"clearance":0.835} → footprint (-0.26, -8.01) (0.26, -8.01) (0.26, -7.49) (-0.26, -7.49), height 1.56
- dining-sideboard mediaConsole at (-3.02, -7.78) rot 90 p {"len":1.7,"tv":false} → footprint (-3.23, -6.93) (-3.23, -8.64) (-2.82, -8.64) (-2.82, -6.93), height 0.50
- dining-art art at (-3.23, -7.78) rot 90 y 1.59 p {"w":1.24,"h":0.72,"seed":4,"model":"dc_art_field","modelWidth":0.85,"modelDepth":0.043,"modelHeight":0.65} → footprint (-3.24, -7.30) (-3.24, -8.27) (-3.21, -8.27) (-3.21, -7.30), height 0.72
- kitchen-run kitchenRun at (4.56, -9.51) rot 0 p {"len":2.4,"sinkAt":-0.58,"rangeAt":0.5,"fridge":false,"hood":false,"uppers":"none","backsplashH":0.1} → footprint (3.36, -9.83) (5.76, -9.83) (5.76, -9.18) (3.36, -9.18), height 1.27
- kitchen-fridge fridge at (6.25, -9.51) rot 0 → footprint (5.79, -9.83) (6.71, -9.83) (6.71, -9.17) (5.79, -9.17), height 2.30
- kitchen-island island at (5.23, -7.36) rot 0 p {"len":2.35,"depth":0.98,"seats":3,"waterfall":true} → footprint (4.06, -7.86) (6.40, -7.86) (6.40, -6.87) (4.06, -6.87), height 0.91
- kitchen-stool1 barStool at (4.50, -6.71) rot 180 p {"model":"se_stool_ocher_counter","modelWidth":0.43953488372093025,"modelDepth":0.42,"modelHeight":0.98} → footprint (4.67, -6.54) (4.33, -6.54) (4.33, -6.88) (4.67, -6.88), height 0.65
- kitchen-stool2 barStool at (5.23, -6.71) rot 180 p {"model":"se_stool_ocher_counter","modelWidth":0.43953488372093025,"modelDepth":0.42,"modelHeight":0.98} → footprint (5.40, -6.54) (5.06, -6.54) (5.06, -6.88) (5.40, -6.88), height 0.65
- kitchen-stool3 barStool at (5.96, -6.71) rot 180 p {"model":"se_stool_ocher_counter","modelWidth":0.43953488372093025,"modelDepth":0.42,"modelHeight":0.98} → footprint (6.13, -6.54) (5.79, -6.54) (5.79, -6.88) (6.13, -6.88), height 0.65
- kitchen-light1 pendant at (4.50, -7.36) rot 0 y ceiling p {"style":"bell","drop":1.04,"dia":0.32,"finish":"plaster","colorTemperature":2650,"clearance":0.82} → footprint (4.34, -7.52) (4.66, -7.52) (4.66, -7.20) (4.34, -7.20), height 1.23
- kitchen-light2 pendant at (5.23, -7.36) rot 0 y ceiling p {"style":"bell","drop":1.04,"dia":0.32,"finish":"plaster","colorTemperature":2650,"clearance":0.82} → footprint (5.07, -7.52) (5.39, -7.52) (5.39, -7.20) (5.07, -7.20), height 1.23
- kitchen-light3 pendant at (5.96, -7.36) rot 0 y ceiling p {"style":"bell","drop":1.04,"dia":0.32,"finish":"plaster","colorTemperature":2650,"clearance":0.82} → footprint (5.80, -7.52) (6.12, -7.52) (6.12, -7.20) (5.80, -7.20), height 1.23
- primary-bed bed at (-9.21, -8.25) rot 90 p {"size":"king","headH":0.84,"model":"bb_oak_platform_queen","modelWidth":2.09,"modelDepth":2.19,"modelHeight":0.84} → footprint (-10.39, -7.21) (-10.39, -9.29) (-8.13, -9.29) (-8.13, -7.21), height 1.16
- primary-ns1 nightstand at (-10.61, -6.92) rot 90 p {"w":0.45,"model":"tb_nightstand_oak_taper","modelWidth":0.45,"modelDepth":0.4,"modelHeight":0.52} → footprint (-10.81, -6.70) (-10.81, -7.14) (-10.41, -7.14) (-10.41, -6.70), height 0.52
- primary-ns2 nightstand at (-10.61, -9.60) rot 90 p {"w":0.43,"model":"tb_nightstand_oak_taper","modelWidth":0.43,"modelDepth":0.4,"modelHeight":0.52} → footprint (-10.81, -9.38) (-10.81, -9.82) (-10.41, -9.82) (-10.41, -9.38), height 0.52
- primary-lamp1 tableLamp at (-10.61, -6.92) rot 0 y 0.97 p {"model":"dc_table_ceramic","modelWidth":0.23199999999999998,"modelDepth":0.23199999999999998,"modelHeight":0.31792592592592595,"colorTemperature":2650} → footprint (-10.71, -7.02) (-10.51, -7.02) (-10.51, -6.82) (-10.71, -6.82), height 0.55
- primary-lamp2 tableLamp at (-10.61, -9.60) rot 0 y 0.97 p {"model":"dc_table_ceramic","modelWidth":0.23199999999999998,"modelDepth":0.23199999999999998,"modelHeight":0.31792592592592595,"colorTemperature":2650} → footprint (-10.71, -9.70) (-10.51, -9.70) (-10.51, -9.50) (-10.71, -9.50), height 0.55
- primary-rug rug at (-9.06, -8.23) rot 90 p {"len":2.95,"wid":2.65,"model":"dc_rug_persian_8x10","modelWidth":2.95,"modelDepth":2.65,"modelHeight":0.0091} → footprint (-10.39, -6.75) (-10.39, -9.71) (-7.73, -9.71) (-7.73, -6.75), height 0.01
- primary-art art at (-7.31, -5.77) rot 180 y 1.84 p {"centerY":1.485,"w":1.62,"h":0.68,"seed":7,"model":"dc_art_field","modelWidth":0.85,"modelDepth":0.043,"modelHeight":0.65} → footprint (-6.87, -5.77) (-7.75, -5.77) (-7.75, -5.79) (-6.87, -5.79), height 0.68
- primary-dresser dresser at (-8.35, -9.57) rot 0 p {"len":1.23,"model":"tb_chest_brass_pulls","modelWidth":1.0304000000000002,"modelDepth":0.46,"modelHeight":0.78} → footprint (-8.97, -9.81) (-7.73, -9.81) (-7.73, -9.33) (-8.97, -9.33), height 0.78
- primary-plant plantPot at (-6.78, -6.08) rot 0 p {"h":1.4,"model":"dc_pampas_plant","modelWidth":0.48,"modelDepth":0.44891280947255113,"modelHeight":1.189} → footprint (-7.02, -6.36) (-6.60, -6.36) (-6.60, -5.86) (-7.02, -5.86), height 1.20
- bed2-bed bed at (-9.55, -2.65) rot 90 p {"size":"queen","headH":0.82,"lowProfile":true,"model":"bb_oak_platform_queen","modelWidth":1.76,"modelDepth":2.19,"modelHeight":0.82} → footprint (-10.73, -1.77) (-10.73, -3.53) (-8.47, -3.53) (-8.47, -1.77), height 0.82
- bed2-ns nightstand at (-7.48, -0.99) rot -90 p {"w":0.42,"model":"tb_nightstand_oak_taper","modelWidth":0.42,"modelDepth":0.4,"modelHeight":0.52} → footprint (-7.28, -1.20) (-7.28, -0.78) (-7.68, -0.78) (-7.68, -1.20), height 0.52
- bed2-rug rug at (-9.05, -2.65) rot 90 p {"len":2.5,"wid":2.1,"model":"dc_rug_persian_8x10","modelWidth":2.5,"modelDepth":2.1,"modelHeight":0.0091} → footprint (-10.10, -1.40) (-10.10, -3.90) (-8.00, -3.90) (-8.00, -1.40), height 0.01
- bed2-dresser dresser at (-10.60, -1.07) rot 90 p {"len":1.05,"model":"tb_chest_brass_pulls","modelWidth":1.0304000000000002,"modelDepth":0.46,"modelHeight":0.78} → footprint (-10.84, -0.55) (-10.84, -1.59) (-10.36, -1.59) (-10.36, -0.55), height 0.78
- bed3-bed bed at (-5.19, -2.06) rot -90 p {"size":"queen","model":"bb_oak_platform_queen","modelWidth":1.76,"modelDepth":2.19,"modelHeight":0.95} → footprint (-4.00, -2.94) (-4.00, -1.18) (-6.27, -1.18) (-6.27, -2.94), height 1.16
- bed3-ns nightstand at (-3.76, -3.22) rot -90 p {"w":0.42,"model":"tb_nightstand_oak_taper","modelWidth":0.42,"modelDepth":0.4,"modelHeight":0.52} → footprint (-3.56, -3.43) (-3.56, -3.01) (-3.97, -3.01) (-3.97, -3.43), height 0.52
- bed3-rug rug at (-5.52, -2.06) rot -90 p {"len":2.65,"wid":2.1,"model":"dc_rug_persian_8x10","modelWidth":2.65,"modelDepth":2.1,"modelHeight":0.0091} → footprint (-4.47, -3.39) (-4.47, -0.73) (-6.57, -0.73) (-6.57, -3.39), height 0.01
- bed3-dresser dresser at (-6.17, -4.19) rot 0 p {"len":1.05,"model":"tb_chest_brass_pulls","modelWidth":1.0304000000000002,"modelDepth":0.46,"modelHeight":0.78} → footprint (-6.70, -4.43) (-5.65, -4.43) (-5.65, -3.95) (-6.70, -3.95), height 0.78
- bed4-bed bed at (5.93, -2.31) rot 0 p {"size":"queen","model":"bb_oak_platform_queen","modelWidth":1.76,"modelDepth":2.19,"modelHeight":0.95} → footprint (5.05, -3.50) (6.80, -3.50) (6.80, -1.23) (5.05, -1.23), height 1.16
- bed4-ns nightstand at (4.77, -3.73) rot 0 p {"w":0.42,"model":"tb_nightstand_oak_taper","modelWidth":0.42,"modelDepth":0.4,"modelHeight":0.52} → footprint (4.56, -3.94) (4.98, -3.94) (4.98, -3.53) (4.56, -3.53), height 0.52
- bed4-rug rug at (5.58, -1.98) rot 0 p {"len":2.55,"wid":2.1,"model":"dc_rug_persian_8x10","modelWidth":2.55,"modelDepth":2.1,"modelHeight":0.0091} → footprint (4.30, -3.03) (6.85, -3.03) (6.85, -0.93) (4.30, -0.93), height 0.01
- bed4-dresser dresser at (3.81, -2.63) rot 90 p {"len":1.02,"model":"tb_chest_brass_pulls","modelWidth":1.02,"modelDepth":0.45535714285714285,"modelHeight":0.78} → footprint (3.57, -2.12) (3.57, -3.14) (4.05, -3.14) (4.05, -2.12), height 0.78
- primary-vanity vanity at (-4.66, -9.55) rot 0 p {"len":1.36,"depth":0.5,"sinks":2,"fixture":"black","mirrorShape":"round"} → footprint (-5.46, -9.81) (-3.86, -9.81) (-3.86, -9.30) (-5.46, -9.30), height 1.58
- primary-shower shower at (-4.01, -8.43) rot -90 p {"w":1.3,"d":0.93} → footprint (-3.54, -9.08) (-3.54, -7.78) (-4.48, -7.78) (-4.48, -9.08), height 2.13
- primary-toilet toilet at (-5.63, -7.90) rot 180 → footprint (-5.44, -7.55) (-5.82, -7.55) (-5.82, -8.21) (-5.44, -8.21), height 0.75
- hall-vanity vanity at (-4.30, -7.25) rot 0 p {"len":0.85,"depth":0.43,"sinks":1,"fixture":"black","mirrorShape":"round"} → footprint (-4.73, -7.48) (-3.87, -7.48) (-3.87, -7.03) (-4.73, -7.03), height 1.59
- hall-shower shower at (-5.87, -6.65) rot 90 p {"w":1.5,"d":0.9} → footprint (-6.32, -5.90) (-6.32, -7.40) (-5.41, -7.40) (-5.41, -5.90), height 2.13
- hall-toilet toilet at (-5.05, -7.23) rot 0 → footprint (-5.24, -7.58) (-4.86, -7.58) (-4.86, -6.92) (-5.24, -6.92), height 0.75
- garage-shelves shelving at (13.59, -7.20) rot -90 p {"len":1.75} → footprint (13.76, -8.07) (13.76, -6.32) (13.42, -6.32) (13.42, -8.07), height 2.24
- porch-table diningTable at (-7.13, 1.30) rot 0 p {"len":1.53,"wid":0.75,"legs":"four","model":"tb_dining_round_pedestal","modelWidth":0.7500000000000001,"modelDepth":0.7500000000000001,"modelHeight":0.75} → footprint (-7.89, 0.93) (-6.37, 0.93) (-6.37, 1.68) (-7.89, 1.68), height 0.75
- porch-chair1 diningChair at (-7.56, 0.80) rot 0 p {"fabric":"main","model":"se_dining_padded_oak","modelWidth":0.59,"modelDepth":0.55,"modelHeight":0.79} → footprint (-7.78, 0.52) (-7.34, 0.52) (-7.34, 1.01) (-7.78, 1.01), height 0.78
- porch-chair2 diningChair at (-6.70, 0.80) rot 0 p {"fabric":"main","model":"se_dining_padded_oak","modelWidth":0.59,"modelDepth":0.55,"modelHeight":0.79} → footprint (-6.92, 0.52) (-6.48, 0.52) (-6.48, 1.01) (-6.92, 1.01), height 0.78
- porch-chair3 diningChair at (-7.56, 1.82) rot 180 p {"fabric":"main","model":"se_dining_padded_oak","modelWidth":0.59,"modelDepth":0.55,"modelHeight":0.79} → footprint (-7.34, 2.10) (-7.78, 2.10) (-7.78, 1.61) (-7.34, 1.61), height 0.78
- porch-chair4 diningChair at (-6.70, 1.82) rot 180 p {"fabric":"main","model":"se_dining_padded_oak","modelWidth":0.59,"modelDepth":0.55,"modelHeight":0.79} → footprint (-6.48, 2.10) (-6.92, 2.10) (-6.92, 1.61) (-6.48, 1.61), height 0.78
- porch-chair-west outdoorChair at (-9.74, 1.18) rot 26 p {"model":"od_weathered_adirondack","modelWidth":0.6673333333333333,"modelDepth":0.78,"modelHeight":0.95} → footprint (-10.31, 0.98) (-9.54, 0.61) (-9.17, 1.38) (-9.94, 1.75), height 0.88
- porch-planter planterUrn at (-4.65, 0.91) rot 0 p {"h":0.91,"seed":3} → footprint (-5.30, 0.30) (-4.08, 0.30) (-4.08, 1.46) (-5.30, 1.46), height 1.87
- entry-planter1 planterUrn at (-2.69, 3.82) rot 0 p {"h":0.95,"seed":4} → footprint (-3.30, 3.21) (-2.05, 3.21) (-2.05, 4.45) (-3.30, 4.45), height 1.89
- entry-planter2 planterUrn at (2.69, 3.82) rot 0 p {"h":0.95,"seed":5} → footprint (2.12, 3.17) (3.27, 3.17) (3.27, 4.46) (2.12, 4.46), height 1.90
- design-curtain-primary-rear-window curtain at (-8.00, -9.82) rot 0 level main p {"w":1.84,"h":2.44,"open":0.78,"model":"dc_curtain_flax","modelWidth":1.9400000000000002,"modelDepth":0.13,"modelHeight":2.44} → footprint (-9.02, -9.92) (-6.98, -9.92) (-6.98, -9.78) (-9.02, -9.78), height 2.46

## Lint violations now (0)
