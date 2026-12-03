# Aspen sea and shoreline

The app uses metres with Y up. Aspen's offshore bearing is **0° from +Z
toward +X**, so offshore is +Z and the mean shoreline runs along X. The
instantaneous shoreline tangent varies with the bends. At the centerline its
tangent is about 34.8° from +X toward +Z.

| Value | App coordinate or derivation |
| --- | --- |
| Sea level | **Y = −38.5 m** from `oceanLevel(site)`: Aspen has no explicit slope drop, so `−40 + 1.5` applies |
| Shore base | **105 m** from `slope.flat + 97` with `slope.flat = 8` |
| Shore phase | **0.4 rad** from `slope.toward * 0.047 + 0.4` |
| Centerline waterline | **(0, −38.5, 109.241)** |
| App water mesh origin | **(0, −38.5, 67)** from `shoreBase − 38`. The app runs the hidden mesh under the coast from here. |
| Blender conversion | **(x, −z, y)** with water at Blender **Z = −38.5 m** toward **−Y** |

At the 0° bearing, the cross-shore test in app coordinates is
`z >= shore(x)`, with

```text
shore(x) = 105 + 12 sin(0.028 x + 0.4)
               + 6.5 sin(0.066 x - 0.4)
               + 2.1 sin(0.147 x + 1.6)
               + 38 (1 - exp(-x² / 18500))
```

Example shoreline points at X = −100, −30, 0, 30 and 100 m have Z =
107.423, 96.524, 109.241, 124.087 and 118.455 m respectively.
`coastalHeight` reaches sea level when inland distance is zero. Away from
the coast the formula's analytic lower bound is `105 − 12 − 6.5 − 2.1 =
84.4 m`.

The supplied GLB already contains an `ocean` mesh at the app's mesh origin.
With `--ocean`, Blender replaces it with a flat mesh at the reference sea
level. The landward edge samples the shoreline every 2 m, with a 0.045 m
seaward offset to cover the maximum chord interpolation error. The mesh
extends to ±38,000 m across and +38,000 m offshore, with a 42,000 m camera far
clip. The Principled shader uses deep teal, roughness 0.05 and an IOR of
1.333. A 23% diffuse water-color contribution retains teal at grazing angles.
Procedural directional bump uses the camera timestamp to shift the waves.

## Fixed orbit constraint

Frame 0 starts at app Z = 41.6 m and looks toward app Z = 3.6 m. Both
horizontal image edges also look toward decreasing Z. Every ray in the
view thus stays below the shoreline's minimum possible Z of 84.4 m. Frame
779 is within 0.31 m of the same camera station and also faces inland.
Water in either frame would require changing the supplied view or placing
water inland of the coast.

In the 1280×720 review, frame 390 shows the +Z water beyond the roofline,
with dry terrain throughout the visible lot. Frame 295 also shows offshore
water through a gap in the trees. The roofline and foreground vegetation
hide the shore contact at both of those poses. The water is subdued at this
grazing angle.

Source definitions are in `live/src/model/homes/aspen.ts`,
`live/src/landscape/coastalSite.ts`, `live/src/landscape/terrain.ts` and
`live/src/landscape/ocean.ts`.
