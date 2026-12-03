# OpenCode task: Aspen master QA tooling, pass 2 (everything stays inside this repository folder)

Rules: do not read or write anything outside this repository folder. Inputs are in `.qa-input/` (3 JPEG smoke frames 0000.jpg, 0390.jpg, 0779.jpg at 1280x720, and cam_path.json). The folder is git-excluded; do not commit it.

Write these Node ESM scripts (no npm installs; use `ffmpeg` from PATH):
1. tools/aspen-master/qa/framediff.mjs: arguments: a frame folder and a frame pattern. Downscale each frame to 160x90 grayscale with ffmpeg (raw output piped or written to a temp file inside `.qa-input/`), compute the mean absolute difference between consecutive frames, print a table, and flag any value above 3x the median.
2. tools/aspen-master/qa/contact.mjs: builds one contact-sheet JPEG every N frames (default 39) with ffmpeg's `select` and `tile` filters. Output into `.qa-input/`.
3. tools/aspen-master/qa/camcheck.mjs: reads `cam_path.json` (780 frames, 13.846 deg/s, radius 38, height 7.6, constant second difference) and prints PASS or FAIL with the numbers.
4. tools/aspen-master/qa/README.md: how to run each script.

Tests: run each script on `.qa-input/`. Make 10 synthetic test frames inside `.qa-input/synthetic/` with ffmpeg (solid colours) and run framediff on them. Paste the exact output of each run into tools/aspen-master/qa/TEST-OUTPUT.md. Say plainly which tests passed and which failed.
