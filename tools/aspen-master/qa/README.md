# Aspen master QA scripts

Node ESM scripts that use `ffmpeg` from `PATH`. No npm install is required.
Inputs and generated files live in `.qa-input/` (git-excluded, do not commit).

## framediff.mjs

Downscales every matching frame to 160x90 grayscale with ffmpeg, computes the
mean absolute difference between consecutive frames, prints a table, and flags
any difference above 3x the median.

```sh
node tools/aspen-master/qa/framediff.mjs .qa-input "*.jpg"
node tools/aspen-master/qa/framediff.mjs <render-folder> "%04d.jpg"
```

The pattern may be a printf sequence (`%04d.jpg`, read from frame 0 until a
file is missing) or a glob (`*.jpg`, sorted naturally). The folder and pattern
are both required.

## contact.mjs

Builds one contact-sheet JPEG from frames sampled every N frames using ffmpeg's
`select` and `tile` filters.

```sh
node tools/aspen-master/qa/contact.mjs
node tools/aspen-master/qa/contact.mjs .qa-input "*.jpg" 1 .qa-input/contact-all.jpg
node tools/aspen-master/qa/contact.mjs <render-folder> "%04d.jpg" 39 .qa-input/contact-build.jpg
```

Arguments: `[frame-folder] [frame-pattern] [every-N] [output.jpg]`.
Defaults: `.qa-input`, `%04d.jpg`, `39`, `<frame-folder>/contact.jpg`.

## camcheck.mjs

Reads `cam_path.json` and prints PASS or FAIL with the measured numbers: frame
count, radius, height, angular speed, and constant second difference.

```sh
node tools/aspen-master/qa/camcheck.mjs
node tools/aspen-master/qa/camcheck.mjs .qa-input/cam_path.json
```

The optional argument is the path to `cam_path.json`; it defaults to
`.qa-input/cam_path.json`. Exit code is 0 for PASS and 1 for FAIL.

## Test log

See `TEST-OUTPUT.md` for the exact output of each script run on `.qa-input/`
and on the synthetic solid-colour frames.
