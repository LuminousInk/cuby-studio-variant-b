#!/usr/bin/env bash
# Assemble the demonstration.cuby-technologies.com deploy folder:
#   site/demo/public          the existing site + /studio page (committed)
#   + public/studio/app       public Cuby Studio build (CUBY_PUBLIC=1)
# Usage: tools/site/build-demo.sh <out-dir>, then deploy <out-dir> with the Netlify MCP deploy-site command
# (run it with NODE_USE_ENV_PROXY=1 in this container).
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
OUT="$(realpath -m -- "${1:?usage: build-demo.sh <out-dir>}")"
TMP="$(mktemp -d)"
rm -rf "$OUT"; mkdir -p "$OUT"; cp -a "$ROOT/site/demo/." "$OUT/"
rm -rf "$OUT/public/studio/_test" "$OUT/public/studio/private"
cd "$ROOT/live"
CUBY_PUBLIC=1 npx vite build --outDir "$TMP/public" --emptyOutDir > "$TMP/public.log" 2>&1 || { tail -20 "$TMP/public.log"; exit 1; }
cp -a "$TMP/public" "$OUT/public/studio/app"
node "$ROOT/tools/site/prepare-studio.mjs" "$OUT/public/studio"
echo "assembled $OUT ($(du -sh "$OUT" | cut -f1))"
rm -rf "$TMP"
