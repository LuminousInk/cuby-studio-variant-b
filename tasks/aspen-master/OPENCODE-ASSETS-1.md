# OpenCode task: CC0 asset fetch tool (stay inside this repository folder)

Rules: use only paths inside this repository folder. Never run `cd` to another folder, never use absolute paths outside the repo, and do not request external directory access. Do not commit anything. Do not run a real download in this task. Do not run or open any downloaded file.

Context: the Aspen look pass needs CC0 textures and plant models. Licences and credits are recorded in `docs/aspen-master/CREDITS.md`. Read that file first and keep every existing entry exactly as it is.

## Build

1. `tools/aspen-master/assets/fetch-cc0.mjs`: Node 24 ESM, built-ins only (`node:fs`, `node:path`, `node:crypto`, `node:child_process`, global `fetch`). No npm installs.
   Arguments: `--manifest <file> --out <dir> [--only <id>] [--dry-run] [--max-mb 300]`
   - `--out` is required. Refuse to run without it.
   - Manifest: `{"_schema": "...", "assets": [{"id", "url", "licence": "CC0-1.0", "author", "sourcePage", "kind": "texture|hdri|model", "sha256": optional}]}`.
   - Only https. Only these hosts, matched exactly: `dl.polyhaven.org` and `ambientcg.com`. Refuse anything else.
   - Follow redirects by hand (`redirect: "manual"`), at most 3 hops, and apply the same host rule to every hop.
   - Refuse a file larger than `--max-mb`, both by Content-Length and while streaming.
   - Write `<out>/<id>/<filename>`. Compute sha256 and byte size. If the manifest gives a sha256 and it does not match, delete the file and fail.
   - Write `<out>/<id>/SOURCE.json`: id, url, final url, licence, author, sourcePage, sha256, bytes, retrieved date (YYYY-MM-DD). Never record environment variables, user names or absolute paths.
   - Zip files: list the entries with `tar -tf` first. Refuse the archive if any entry is absolute, has a drive letter, contains a `..` segment, or is a link. Only then run `tar -xf <zip> -C <out>/<id>/`. Afterwards keep only files with these extensions: `.jpg .jpeg .png .exr .hdr .webp .gltf .glb .bin .txt .json .md`, and delete everything else.
   - Append to `docs/aspen-master/CREDITS.md` a section for the id if none exists (check for the text `id: <id>`). Each section has the id, source page, licence CC0-1.0, author, and a file list with sha256. Append only.
   - Print one line per asset (id, bytes, first 12 sha256 characters, result). Exit non-zero on any failure.
   - `--dry-run`: validate the manifest and print each planned URL and whether its host passes. No network and no writes.

2. `tools/aspen-master/assets/fetch-cc0.test.mjs` (no network):
   - Host check: `https://dl.polyhaven.org/a` OK; `https://ambientcg.com/get?file=a` OK; `http://ambientcg.com/a` refused; `https://evil.example/a` refused; `https://ambientcg.com.evil.example/a` refused.
   - Entry check: `a/b.jpg` OK; `../x.jpg`, `/etc/x.jpg`, `C:\x.jpg`, `a/../../x.jpg`, `a\..\x.jpg` and `run.exe` refused.
   - sha256 of the string `abc` equals `ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad`.
   - Zip round trip: put a small PNG at `.qa-input/zipcheck/src/tex.png`, create `.qa-input/zipcheck/tex.zip` with `tar -a -c -f <zip> -C .qa-input/zipcheck/src tex.png`, run the entry check on its listing, then extract to `.qa-input/zipcheck/out/`. If `tar -a` is not supported on this machine, say so in the test output.

3. `tools/aspen-master/assets/cc0-manifest.json`: `{"_schema": "...", "assets": []}`. No entries yet.

4. `tools/aspen-master/assets/README.md`: what the tool does, its rules, and how to run it.

## Test

Run these and record them, with the complete commands and output, in `tools/aspen-master/assets/TEST-OUTPUT.md`:
- `node tools/aspen-master/assets/fetch-cc0.test.mjs`
- `node tools/aspen-master/assets/fetch-cc0.mjs --manifest tools/aspen-master/assets/cc0-manifest.json --out .qa-input/assets-test --dry-run`
- `node tools/aspen-master/assets/fetch-cc0.mjs --manifest tools/aspen-master/assets/cc0-manifest.json --out .qa-input/assets-test` (the manifest is empty, so this must exit 0 and download nothing).

Say plainly which tests passed and which failed. Do not claim that a download worked.

## Report

Final message, under 25 lines: files written, test results, and any deviation from this brief.
