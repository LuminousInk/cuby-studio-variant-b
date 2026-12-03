# OpenCode task: fix the QA scripts (stay inside this repository folder)

Rules: use only paths inside this repository folder. Never run `cd` to another folder, never use absolute paths outside the repo, and do not request external directory access. Inputs are in `.qa-input/` (git-excluded): 0000.jpg, 0390.jpg, 0779.jpg (1280x720 smoke frames) and cam_path.json.

Fix these, in place, in `tools/aspen-master/qa/`:

1. `contact.mjs`: passing a glob such as "*.jpg" makes ffmpeg fail with an unhandled error. Build the input list yourself: sort the matching files by their numeric frame number, write a temporary list file inside `.qa-input/`, and feed ffmpeg with the concat demuxer (or the image2 demuxer with `-pattern_type glob` only if it works on this ffmpeg). Support both a printf pattern (`%04d.jpg`) and a glob. Honour `every N` (default 39). Make sure a missing or empty folder prints a clear error and exits non-zero.
2. `framediff.mjs`: it currently labels pairs by list position. Label each pair with the real frame numbers parsed from the filenames (for example 0000 and 0390). Keep the median and 3x-median flag. Print a clear error for missing frames.
3. Update `README.md` to match both scripts (usage, arguments, the flag meaning).

Test (paths relative to the repo):
- `node tools/aspen-master/qa/camcheck.mjs .qa-input/cam_path.json` (must still print PASS).
- `node tools/aspen-master/qa/framediff.mjs .qa-input "*.jpg"`.
- `node tools/aspen-master/qa/contact.mjs .qa-input "*.jpg"` and with `"%04d.jpg"` if the frames are numbered consecutively in a test folder. Create a synthetic consecutive sequence of 40 solid-colour JPEGs inside `.qa-input/synthetic/` with ffmpeg, and test both scripts on it.

Write the exact commands and their full output into `tools/aspen-master/qa/TEST-OUTPUT.md`, replacing the earlier file if one exists. Say plainly which test passed and which failed. Do not commit anything.
