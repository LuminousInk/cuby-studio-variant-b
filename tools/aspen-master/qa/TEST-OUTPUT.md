# QA script test output

All commands were run from the repository root. `ffmpeg` version used:
`ffmpeg version 9.1-full_build-www.gyan.dev`.

Result summary: **all tests passed** (exit code 0 for every command).
No test failed.

Before the `framediff.mjs .qa-input "*.jpg"` run, the previously generated
`.qa-input/contact.jpg` was removed so that the `*.jpg` glob matches only the
three smoke frames.

## 1. camcheck.mjs

```sh
node tools/aspen-master/qa/camcheck.mjs .qa-input/cam_path.json
```

```text
File: <repo>\.qa-input\cam_path.json
Frames: 780 (expected 780) ok
Metadata: fps 30 duration 26 (expected 30, 26) ok
Radius: 38.000000000 .. 38.000000000 (expected 38) ok
Height: 7.600000000 .. 7.600000000 (expected 7.6) ok
Angular speed: 13.846154 .. 13.846154 deg/s (expected 13.846154, max error 3.734e-12) ok
Second difference: 2.465766e-3 .. 2.465766e-3 (expected magnitude 2.465766e-3, max vector error 1.408e-13) ok
PASS
```

Passed (exit 0): prints `PASS`.

## 2. framediff.mjs on the smoke frames

```sh
node tools/aspen-master/qa/framediff.mjs .qa-input "*.jpg"
```

```text
Frames: 3 in <repo>\.qa-input (pattern *.jpg)
Downscaled to 160x90 grayscale

pair  frame-a  frame-b  mean-abs-diff  flag
   1     0000     0390        41.2468  
   2     0390     0779        41.2535  

Median: 41.2501
Threshold (3x median): 123.7504
Flagged: none
```

Passed (exit 0): pairs are labelled with the real frame numbers `0000`,
`0390`, `0779`, not list positions.

## 3. contact.mjs on the smoke frames

```sh
node tools/aspen-master/qa/contact.mjs .qa-input "*.jpg"
```

```text
Frames: 3, every 39 -> 1 selected
Grid: 1x1 of 320x180
Output: <repo>\.qa-input\contact.jpg
Wrote <repo>\.qa-input\contact.jpg (16979 bytes)
```

Passed (exit 0): the glob is now expanded by the script and fed to ffmpeg via a
temporary concat list; no unhandled ffmpeg error.

## 4. Synthetic consecutive sequence (40 solid-colour JPEGs)

```sh
rm -f .qa-input/synthetic/*.jpg
ffmpeg -hide_banner -v error -y -f lavfi -i "color=c=black:s=320x180:r=1:d=40" -vf "geq=lum='20+5*N':cb=128:cr=128" -start_number 0 -q:v 2 .qa-input/synthetic/%04d.jpg
```

Created `0000.jpg` through `0039.jpg` (40 frames) in `.qa-input/synthetic/`.

## 5. framediff.mjs on the synthetic sequence (glob)

```sh
node tools/aspen-master/qa/framediff.mjs .qa-input/synthetic "*.jpg"
```

```text
Frames: 40 in <repo>\.qa-input\synthetic (pattern *.jpg)
Downscaled to 160x90 grayscale

pair  frame-a  frame-b  mean-abs-diff  flag
   1     0000     0001         5.0000  
   2     0001     0002         6.0000  
   3     0002     0003         6.0000  
   4     0003     0004         6.0000  
   5     0004     0005         6.0000  
   6     0005     0006         6.0000  
   7     0006     0007         5.0000  
   8     0007     0008         6.0000  
   9     0008     0009         6.0000  
  10     0009     0010         6.0000  
  11     0010     0011         6.0000  
  12     0011     0012         6.0000  
  13     0012     0013         5.0000  
  14     0013     0014         6.0000  
  15     0014     0015         6.0000  
  16     0015     0016         6.0000  
  17     0016     0017         6.0000  
  18     0017     0018         5.0000  
  19     0018     0019         6.0000  
  20     0019     0020         6.0000  
  21     0020     0021         6.0000  
  22     0021     0022         6.0000  
  23     0022     0023         6.0000  
  24     0023     0024         5.0000  
  25     0024     0025         6.0000  
  26     0025     0026         6.0000  
  27     0026     0027         6.0000  
  28     0027     0028         6.0000  
  29     0028     0029         5.0000  
  30     0029     0030         6.0000  
  31     0030     0031         6.0000  
  32     0031     0032         6.0000  
  33     0032     0033         6.0000  
  34     0033     0034         6.0000  
  35     0034     0035         5.0000  
  36     0035     0036         6.0000  
  37     0036     0037         6.0000  
  38     0037     0038         6.0000  
  39     0038     0039         6.0000  

Median: 6.0000
Threshold (3x median): 18.0000
Flagged: none
```

Passed (exit 0): 40 consecutive frames sorted by frame number and labelled with
the real numbers.

## 6. framediff.mjs on the synthetic sequence (printf pattern)

```sh
node tools/aspen-master/qa/framediff.mjs .qa-input/synthetic "%04d.jpg"
```

```text
Frames: 40 in <repo>\.qa-input\synthetic (pattern %04d.jpg)
Downscaled to 160x90 grayscale

pair  frame-a  frame-b  mean-abs-diff  flag
   1     0000     0001         5.0000  
   2     0001     0002         6.0000  
   3     0002     0003         6.0000  
   4     0003     0004         6.0000  
   5     0004     0005         6.0000  
   6     0005     0006         6.0000  
   7     0006     0007         5.0000  
   8     0007     0008         6.0000  
   9     0008     0009         6.0000  
  10     0009     0010         6.0000  
  11     0010     0011         6.0000  
  12     0011     0012         6.0000  
  13     0012     0013         5.0000  
  14     0013     0014         6.0000  
  15     0014     0015         6.0000  
  16     0015     0016         6.0000  
  17     0016     0017         6.0000  
  18     0017     0018         5.0000  
  19     0018     0019         6.0000  
  20     0019     0020         6.0000  
  21     0020     0021         6.0000  
  22     0021     0022         6.0000  
  23     0022     0023         6.0000  
  24     0023     0024         5.0000  
  25     0024     0025         6.0000  
  26     0025     0026         6.0000  
  27     0026     0027         6.0000  
  28     0027     0028         6.0000  
  29     0028     0029         5.0000  
  30     0029     0030         6.0000  
  31     0030     0031         6.0000  
  32     0031     0032         6.0000  
  33     0032     0033         6.0000  
  34     0033     0034         6.0000  
  35     0034     0035         5.0000  
  36     0035     0036         6.0000  
  37     0036     0037         6.0000  
  38     0037     0038         6.0000  
  39     0038     0039         6.0000  

Median: 6.0000
Threshold (3x median): 18.0000
Flagged: none
```

Passed (exit 0): printf pattern reads frames 0..39 until the first missing file.

## 7. contact.mjs on the synthetic sequence (glob)

```sh
node tools/aspen-master/qa/contact.mjs .qa-input/synthetic "*.jpg"
```

```text
Frames: 40, every 39 -> 2 selected
Grid: 2x1 of 320x180
Output: <repo>\.qa-input\synthetic\contact.jpg
Wrote <repo>\.qa-input\synthetic\contact.jpg (2605 bytes)
```

Passed (exit 0): glob input, every-N default 39 selects frames 0 and 39.

## 8. contact.mjs on the synthetic sequence (printf pattern)

```sh
node tools/aspen-master/qa/contact.mjs .qa-input/synthetic "%04d.jpg"
```

```text
Frames: 40, every 39 -> 2 selected
Grid: 2x1 of 320x180
Output: <repo>\.qa-input\synthetic\contact.jpg
Wrote <repo>\.qa-input\synthetic\contact.jpg (2605 bytes)
```

Passed (exit 0): printf input works on a consecutive sequence.

## 9. contact.mjs with every-N = 1 (all 40 frames)

```sh
node tools/aspen-master/qa/contact.mjs .qa-input/synthetic "%04d.jpg" 1 .qa-input/synthetic/contact-printf.jpg
```

```text
Frames: 40, every 1 -> 40 selected
Grid: 5x8 of 320x180
Output: <repo>\.qa-input\synthetic\contact-printf.jpg
Wrote <repo>\.qa-input\synthetic\contact-printf.jpg (39976 bytes)
```

Passed (exit 0): every-N argument honoured.

## 10. Error cases (verified manually, not part of the required runs)

```sh
node tools/aspen-master/qa/contact.mjs .qa-input/does-not-exist "*.jpg"
node tools/aspen-master/qa/contact.mjs .qa-input/empty-test "*.jpg"
node tools/aspen-master/qa/framediff.mjs .qa-input/empty-test "*.jpg"
node tools/aspen-master/qa/framediff.mjs .qa-input/does-not-exist "*.jpg"
```

```text
contact.mjs: frame folder not found: <repo>\.qa-input\does-not-exist
contact.mjs: no frames matching "*.jpg" in <repo>\.qa-input\empty-test
framediff.mjs: need at least 2 frames, found 0 matching "*.jpg" in <repo>\.qa-input\empty-test
framediff.mjs: frame folder not found: <repo>\.qa-input\does-not-exist
```

All four exited with code 1 and printed a clear error.
