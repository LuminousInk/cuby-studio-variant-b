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
file is missing) or a glob (`*.jpg`, sorted by the numeric frame number in the
filename). The folder and pattern are both required.

Each output row is labelled with the real frame numbers parsed from the
filenames (for example `0000` and `0390`), not with the list position. The
`flag` column says `FLAG` when that pair's difference is greater than three
times the median difference; the flagged pairs are listed again at the end.
Missing folders and fewer than two matching frames print a clear error and exit
non-zero.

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

The pattern may be a printf sequence (`%04d.jpg`) or a glob (`*.jpg`). Matching
files are sorted by their numeric frame number, written to a temporary concat
list inside `.qa-input/`, and fed to ffmpeg with the concat demuxer. `every-N`
(default 39) keeps every Nth frame. A missing or empty frame folder prints a
clear error and exits non-zero; ffmpeg failures are reported instead of being
left as unhandled exceptions.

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
