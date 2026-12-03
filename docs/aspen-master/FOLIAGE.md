# Aspen hillside foliage

The export's `hillside chaparral and sage` node contains 657 crossed-card
clumps. Their darkest silhouettes read as horizontal streaks on the slopes
behind the house. `--foliage` takes each card's world-space translation as a
Geometry Nodes point, carries over the exported scale and yaw with modest
variation, and instances one of 12 seeded plant meshes. The mix uses coastal
sage, buckwheat and bunchgrass forms. The meshes have tapered stems and bent
leaves or grass blades and use olive, grey-green and dry straw colors.

Both comparisons use frame 0, the same lighting, and matching pixel bounds
from 1280×720 Cycles renders at 32 samples. The original render is on the
left in each image.

| Crop | Rectangle from top left | Comparison |
| --- | --- | --- |
| West hillside | x=32, y=112, 480×144 | The broad black streaks behind the left tree canopy resolve into separate shrubs and grass tufts. |
| East hillside | x=624, y=112, 480×144 | The dense band on the slope becomes a mix of rounded scrub and upright blades with visible ground between clumps. |

The comparisons are `foliage-west.png` and `foliage-east.png` in
`D:/renders/aspen-master/blender-quality-1/`. The distant hills remain
smooth and sparsely planted between the exported anchors. The large
exported tree canopies still read as dark shapes at this lighting angle.
