TASK=terrain-detail. Read tools/agents/COMMON.md first and follow it.
Goal: ground that looks high-resolution up close. Terrain/lawn/dry grass/soil currently look blurry and low-res near the camera.
Do: max anisotropic filtering on all ground textures; a near-camera detail layer (0.3-0.6 m tiling albedo+normal, blended in
by camera distance) for turf, dry grass, soil and rock; stochastic/hex tiling (no visible repeats) at mid distance; sharpen
mip bias slightly; consider 2k versions only of the 2-3 ground textures that matter most (respect the 512-file artifact cap -
replace, don't add). Keep phone low tier cost within ~5%. Verify hero + walk-out foregrounds for all homes, before/after crops.
