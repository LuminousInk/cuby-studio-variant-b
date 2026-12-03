# OpenCode task: Aspen master QA tooling (write only under tools/aspen-master/qa/)

Write these Node scripts (ESM, no installs; use ffmpeg from PATH and the existing frame folders):
1. tools/aspen-master/qa/framediff.mjs: takes a frame folder (NNNN.jpg) and a range; computes the mean absolute difference between consecutive frames on a downscaled grayscale copy (use ffmpeg to produce raw gray bytes; no npm). Prints a table and flags any value above 3x the median.
2. tools/aspen-master/qa/contact.mjs: builds a contact sheet every N frames (default 39) as one JPEG grid, using ffmpeg's tile filter.
3. tools/aspen-master/qa/camcheck.mjs: re-checks D:/renders/aspen-master/cam_path.json (780 frames, 13.846 deg/s, radius 38, constant second difference) and prints PASS/FAIL.
4. tools/aspen-master/qa/README.md: how to run each, with the RENDERS variable.
Test them on the existing smoke folder D:/renders/aspen-master/smoke (3 frames) and on any synthetic folder you create under D:/renders/aspen-master/qa-test/ (make 10 solid-colour JPEGs with ffmpeg). Do not write outside tools/aspen-master/qa/ and D:/renders/aspen-master/qa-test/. Report the exact outputs of each test.
