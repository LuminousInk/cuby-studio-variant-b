TASK=load-time. Read tools/agents/COMMON.md first and follow it.
Goal: first interactive frame fast on a phone over mobile data. The build is ~85 MB across ~500 files; measure what
the first view of each home actually downloads (instrument tools/view.cjs or a scratch Playwright script with request
logging: bytes and count per category) and the time to first frame / to "ready". Then: load only the current home's
assets up front (models, lightmaps, art, trees, textures it uses), defer everything else until idle or until another
home is opened; progressive quality (low-res textures first, swap to full when idle); show the interactive scene
before far vegetation/decor finish (stream them in without hitches); make sure JSON model buffers are as small as
possible (meshopt already — check quantisation), and that nothing is fetched twice. Keep the CSP rules. Report before/after
bytes and timings per home; no visual regressions (screenshots side by side).
