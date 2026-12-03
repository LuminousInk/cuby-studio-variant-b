# assemble.mjs and manifest.mjs test output

All commands were run from the repository root. `ffmpeg` version used:
`ffmpeg version 9.1-full_build-www.gyan.dev`. Node version: `v24.22.2`.

Input: `.qa-input/synthetic/` holds 40 numbered solid-colour JPEGs,
`0000.jpg` through `0039.jpg`.

Result summary: **all required tests passed.**

| Test | Command | Expected | Result |
| --- | --- | --- | --- |
| 1 | encode 40 frames with `--expect 40` | 40-frame, 1.333 s MP4, exit 0 | **PASS** (40 frames, 1.333333 s, exit 0) |
| 2 | encode 40 frames with `--expect 780` | refuse, exit non-zero | **PASS** (refused, exit 1) |
| 3 | write manifest with timing and MP4 | valid manifest, exit 0 | **PASS** (exit 0) |

## 1. assemble.mjs with the correct expected count

```sh
node tools/aspen-master/qa/assemble.mjs .qa-input/synthetic "%04d.jpg" .qa-input/test.mp4 --expect 40
```

```text
Frames: 40 match "%04d.jpg" in .qa-input/synthetic (expected 40) ok
Encoder: H.264 crf 14, yuv420p, 30 fps, -g 30, -bf 0, no audio
Wrote: .qa-input/test.mp4
Duration: 1.333333 s
Frames: 40
Resolution: 320x180
Size: 0.003 MiB (2799 bytes)
```

Exit code: `0`. **Passed:** `ffprobe` reports a 40-frame, 1.333333 s MP4 at
320x180.

## 2. assemble.mjs with the wrong expected count

```sh
node tools/aspen-master/qa/assemble.mjs .qa-input/synthetic "%04d.jpg" .qa-input/test.mp4 --expect 780
```

```text
assemble.mjs: found 40 frames matching "%04d.jpg" in .qa-input/synthetic, but --expect is 780; refusing to encode a different length than the master
```

Exit code: `1`. **Passed:** the script refused to encode and printed a clear
message; this non-zero exit is the expected result.

## 3. manifest.mjs with timing and MP4

Setup:

```sh
cat .qa-input/timing-test.jsonl
```

```text
{"frame":0,"seconds":7.860}
{"frame":390,"seconds":0.034}
{"frame":779,"seconds":0.030}
```

Run:

```sh
node tools/aspen-master/qa/manifest.mjs .qa-input/synthetic .qa-input/manifest-test.json --timing .qa-input/timing-test.jsonl --mp4 .qa-input/test.mp4
```

```text
Wrote: .qa-input/manifest-test.json
Frames: 40 (0000.jpg .. 0039.jpg)
Resolution: 320x180
Timing: 3 entries, min 0.03 s, median 0.034 s, max 7.86 s
MP4: 0.003 MiB, sha256 c90a87066b68f5890342eb0f6e9451609fc95e455bcbbf33adf4ccc66fae507e
```

Exit code: `0`. **Passed.** The complete `.qa-input/manifest-test.json` content:

```json
{
  "frameCount": 40,
  "firstFrame": "0000.jpg",
  "lastFrame": "0039.jpg",
  "resolution": {
    "width": 320,
    "height": 180
  },
  "frameSizes": {
    "totalBytes": 23200,
    "minBytes": 580,
    "medianBytes": 580,
    "maxBytes": 580
  },
  "timing": {
    "perFrame": [
      {
        "frame": 0,
        "seconds": 7.86
      },
      {
        "frame": 390,
        "seconds": 0.034
      },
      {
        "frame": 779,
        "seconds": 0.03
      }
    ],
    "min": 0.03,
    "median": 0.034,
    "max": 7.86
  },
  "mp4": {
    "bytes": 2799,
    "mib": 0.003,
    "sha256": "c90a87066b68f5890342eb0f6e9451609fc95e455bcbbf33adf4ccc66fae507e"
  },
  "tools": {
    "node": "v24.22.2",
    "ffmpeg": "ffmpeg version 9.1-full_build-www.gyan.dev Copyright (c) 2000-2026 the FFmpeg developers",
    "ffprobe": "ffprobe version 9.1-full_build-www.gyan.dev Copyright (c) 2007-2026 the FFmpeg developers"
  }
}
```

The manifest contains no environment variables, user names, or absolute paths.
