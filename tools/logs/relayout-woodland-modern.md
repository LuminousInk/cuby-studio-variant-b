# Relayout woodland-modern: lint 2 → 2

## Primary Suite (bed) — ACCEPTED

lint (home) 2 → 2; this room 0 → 0; walkable 0.492 → 0.518; 6 candidates in 2795 ms

- added pns3: second nightstand
- added plamp3: its lamp
- pns2: narrowed to 0.34 m to fit beside the bed
- dropped pbench (bench): no sensible place
- pns3: narrowed to 0.34 m to fit beside the bed

Before:

### Primary Suite (level main) — map x -10.40..-4.80, z -1.40..3.40; column ticks at whole metres (last digit of x shown)
```
        0    9    8    7    6    5
        |    |    |    |    |    |
 -1.3  ##     i     ##         ##b
 -1.1  ##DDDD#################### 
 -0.9  ##....cccccccccccdd.....DD 
 -0.7  ##...ggggggggggggge.....DD 
 -0.5  ##...ggggggggggggg......DD 
 -0.3  ##...ggggggggggggg......DD 
 -0.1  ##...ggggggggggggg......DD 
  0.1  ##...ggggggggggggg......## 
  0.3  WW...ggggggggggggg......##a
  0.5  WW...ggggggggggggg......##a
  0.7  WW...ggggggggggggg......##a
  0.9  WW...ggggggggggggg......##a
  1.1  WW...ggggggggggggg......##a
  1.3  WW...ggggggggggggg......##a
  1.5  WW...ggggggggggggg......##a
  1.7  WW...ggggggggggggg......##a
  1.9  ##...ggggggggggggg......##a
  2.1  ##...ggggggggggggg......##a
  2.3  ##......................##a
  2.5  ##......................##a
  2.7  ##......................## 
  2.9  ########DDDDDDDDDDDD###### 
  3.1  ########DDDDDDDDDDDD###### 
  3.3                          ###
```
legend: a=fire(fireplace), b=krun(kitchenRun), c=pbed(bed), d=pns2(nightstand), e=plamp2(tableLamp), f=pbench(bench), g=prug(rug), h=pcurtain(curtain), i=ptoilet(toilet)

After:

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
