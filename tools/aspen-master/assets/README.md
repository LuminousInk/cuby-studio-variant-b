# CC0 asset fetcher

`fetch-cc0.mjs` downloads CC0 textures, HDRIs and models listed in a manifest.
It is a Node 24 ESM script that uses only Node built-ins and the global
`fetch`; nothing needs to be installed.

## Rules

- `--out` is required. Files are written to `<out>/<id>/<filename>`.
- Only `https` URLs on exactly these hosts are accepted: `dl.polyhaven.org`
  and `ambientcg.com`. Redirects are followed manually (at most 3 hops) and the
  host rule is applied to every hop.
- A download larger than `--max-mb` (default 300) is refused, checked both from
  `Content-Length` and while streaming.
- The manifest may supply `sha256`. A mismatch deletes the file and fails the
  asset.
- Zip files are inspected with `tar -tvf` before extraction. An archive is
  refused if any entry is absolute, has a drive letter, contains a `..`
  segment, or is a link. After extraction only `.jpg .jpeg .png .exr .hdr
  .webp .gltf .glb .bin .txt .json .md` files are kept; everything else is
  deleted.
- Each asset directory gets a `SOURCE.json` with the id, original and final
  URL, licence, author, source page, sha256, byte size and retrieval date.
- A credits section is appended to `docs/aspen-master/CREDITS.md` for each id
  that does not already have one. Existing entries are never modified.
- One line per asset is printed: id, bytes, first 12 sha256 characters and
  result. The process exits non-zero if any asset fails.

## Manifest

```json
{
  "_schema": "CC0 asset manifest v1",
  "assets": [
    {
      "id": "example",
      "url": "https://dl.polyhaven.org/file/ph-assets/example.zip",
      "licence": "CC0-1.0",
      "author": "Example Author",
      "sourcePage": "https://polyhaven.com/a/example",
      "kind": "texture",
      "sha256": "optional 64 hex characters"
    }
  ]
}
```

`kind` must be `texture`, `hdri` or `model`. `licence` must be `CC0-1.0`.

## Usage

```sh
# Validate the manifest and show planned URLs and host results, no network.
node tools/aspen-master/assets/fetch-cc0.mjs \
  --manifest tools/aspen-master/assets/cc0-manifest.json \
  --out .qa-input/assets-test --dry-run

# Fetch every asset.
node tools/aspen-master/assets/fetch-cc0.mjs \
  --manifest tools/aspen-master/assets/cc0-manifest.json \
  --out .qa-input/assets-test

# Fetch one asset only, with a 50 MB cap.
node tools/aspen-master/assets/fetch-cc0.mjs \
  --manifest tools/aspen-master/assets/cc0-manifest.json \
  --out .qa-input/assets-test --only example --max-mb 50
```

## Tests

```sh
node tools/aspen-master/assets/fetch-cc0.test.mjs
```

The test uses no network. It checks host and archive-entry validation, the
`abc` sha256 vector, and a local `tar` zip round trip. If `tar -a` is not
supported the zip test is skipped and says so.
