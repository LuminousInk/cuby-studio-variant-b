# Aspen master timing (Windows, Intel Arc A750, native D3D11 ANGLE, `--gpu`)

Measured with `render.mjs --gpu`, one browser session per run. Each run's first frame includes shader compilation and scene warm-up; later frames are steady state. Figures come from `$RENDERS/aspen-master/timing.jsonl`.

| Resolution | Frames | Per-frame seconds | Notes |
| --- | --- | --- | --- |
| 1280x720 | 0 | 7.860 | warm-up (includes shader compile) |
| 1280x720 | 390 | 0.034 | steady state |
| 1280x720 | 779 | 0.030 | steady state |
| 2560x1440 | 0 | 7.641 | warm-up |
| 2560x1440 | 390 | 0.086 | steady state |
| 2560x1440 | 779 | 0.128 | steady state |

Decision: the brief's threshold is about 12 s per frame at 2560x1440. Measured steady state is about 0.1 s, so the default stays at **2560x1440**. No 1920x1080 fallback is needed.

Scene: 555 draw calls and about 1.16 million triangles per frame. The shadow map is rendered once because the sun is fixed. Any moving construction part will need `shadowMap.needsUpdate = true` on frames where it moves; the choreography must account for that cost.
