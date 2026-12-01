#!/usr/bin/env bash
# Assemble the demonstration.cuby-technologies.com deploy folder:
#   site/demo/public          the existing site + /studio page (committed)
#   + public/studio/app       public Cuby Studio build (CUBY_PUBLIC=1: LA Rebuild stubbed out, LA assets removed)
#   + public/studio/private   full build minus files identical to the public app (netlify.toml rewrites those),
#                             gated by netlify/edge-functions/studio-gate.ts (password in the STUDIO_PASSWORD env var)
# Usage: tools/site/build-demo.sh <out-dir>, then deploy <out-dir> with the Netlify MCP deploy-site command
# (run it with NODE_USE_ENV_PROXY=1 in this container).
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
OUT="$(realpath -m -- "${1:?usage: build-demo.sh <out-dir>}")"
TMP="$(mktemp -d)"
rm -rf "$OUT"; mkdir -p "$OUT"; cp -a "$ROOT/site/demo/." "$OUT/"
rm -rf "$OUT/public/studio/_test"
cd "$ROOT/live"
CUBY_PUBLIC=1 npx vite build --outDir "$TMP/public" --emptyOutDir > "$TMP/public.log" 2>&1 || { tail -20 "$TMP/public.log"; exit 1; }
npx vite build --outDir "$TMP/full" --emptyOutDir > "$TMP/full.log" 2>&1 || { tail -20 "$TMP/full.log"; exit 1; }
rm -rf "$TMP/public/assets/lightmaps/la-rebuild"
rm -f "$TMP/public/assets/presentation/la-rebuild-"* "$TMP/public/assets/landing/la-rebuild.webp" \
      "$TMP/public/assets/thumbs/la-rebuild.webp" "$TMP/public/assets/previews/la-rebuild.json"
cp -a "$TMP/public" "$OUT/public/studio/app"
cp -a "$TMP/full" "$OUT/public/studio/private"
node "$ROOT/tools/site/prepare-studio.mjs" "$OUT/public/studio"
cd "$OUT/public/studio/private"
find . -type f | while read -r f; do if [ -f "../app/$f" ] && cmp -s "$f" "../app/$f"; then rm "$f"; fi; done
find . -type d -empty -delete
echo "assembled $OUT ($(du -sh "$OUT" | cut -f1)); private keeps $(find . -type f | wc -l) files"
rm -rf "$TMP"
