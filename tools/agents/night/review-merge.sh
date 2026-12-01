#!/usr/bin/env bash
# Gemini art-director review of a merged task's screenshots, so the orchestrator only reads a short verdict.
#   tools/agents/night/review-merge.sh <task>      -> /tmp/cuby-shots/<task>/gemini-verdict.md
# Picks up to 4 key images (contact sheets, after, phone, desktop), downsizes them, asks Gemini (gemini-qa.mjs tries several models; quota errors are common).
set -u
t=$1; d=/tmp/cuby-shots/$t; out=$d/gemini-verdict.md
[ -d "$d" ] || exit 0
[ -s "$out" ] && exit 0
tmp=$(mktemp -d); n=0
for f in $(ls -S "$d"/*contact*.jpg "$d"/*contact*.png "$d"/*after*phone*.png "$d"/*phone*.png "$d"/*desktop*.png "$d"/*after*.jpg "$d"/*.jpg 2>/dev/null | awk '!seen[$0]++'); do
  [ $n -ge 4 ] && break
  case "$f" in *before*|*baseline*|*input*) continue ;; esac
  python3 - "$f" "$tmp/img$n.jpg" <<'EOF' 2>/dev/null || continue
import sys
from PIL import Image
im=Image.open(sys.argv[1]).convert('RGB'); im.thumbnail((1500,1500)); im.save(sys.argv[2],quality=80)
EOF
  n=$((n+1))
done
[ $n -eq 0 ] && { echo "no images" > "$out"; exit 0; }
focus="ultra-luxury, restrained real-estate configurator: uncluttered UI that leaves the model visible, warm champagne and ivory palette, no floating markers, believable photoreal furniture and materials, good sky and landscape, nothing floating or clipping. Task under review: $t. Be strict and concrete."
cd /home/user/cuby-src
NODE_USE_ENV_PROXY=1 timeout 300 node tools/gemini-qa.mjs "$tmp"/img*.jpg "$focus" > "$out.tmp" 2>&1
if grep -qiE "realism score|score" "$out.tmp"; then mv "$out.tmp" "$out"; else echo "gemini unavailable (quota or error): $(head -c 200 "$out.tmp")" > "$out"; rm -f "$out.tmp"; fi
rm -rf "$tmp"
