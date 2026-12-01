#!/usr/bin/env bash
set -euo pipefail

repo="$(cd "$(dirname "$0")/../.." && pwd)"
scratch="${CUBY_EXPORT_WORK:-$(mktemp -d /tmp/cuby-export-qa.XXXXXX)}"
shots="${1:-/tmp/cuby-shots/borg-export-1}"
mkdir -p "$scratch" "$shots"
scratch="$(cd "$scratch" && pwd)"
shots="$(cd "$shots" && pwd)"

if [[ ! -x "$scratch/venv/bin/python" ]]; then
  python3 -I -m venv "$scratch/venv"
fi
if ! XDG_CACHE_HOME="$scratch/cache" MPLCONFIGDIR="$scratch/matplotlib" "$scratch/venv/bin/python" -I -c 'import ezdxf, matplotlib; assert ezdxf.__version__ == "1.4.3" and matplotlib.__version__ == "3.10.3"'; then
  "$scratch/venv/bin/python" -I -m pip install 'ezdxf==1.4.3' 'matplotlib==3.10.3'
fi
if [[ ! -f "$scratch/ifc/node_modules/@ifc-lite/wasm/pkg/ifc-lite_bg.wasm" ]]; then
  npm --cache "$scratch/npm-cache" install --prefix "$scratch/ifc" --ignore-scripts --no-audit --no-fund --save-exact '@ifc-lite/wasm@12.3.0'
fi

if [[ "${CUBY_EXPORT_REUSE:-0}" != 1 ]]; then
  cd "$repo/live"
  CUBY_EXPORT_QA="$scratch/exports" npx vitest run src/export/export.test.ts
fi
cd "$repo"
XDG_CACHE_HOME="$scratch/cache" MPLCONFIGDIR="$scratch/matplotlib" "$scratch/venv/bin/python" -I \
  tools/qa/architecture-dxf.py "$scratch/exports" "$shots" > "$shots/dxf-validation.json"
node tools/qa/architecture-ifc.mjs "$scratch/exports" "$scratch/ifc" > "$shots/ifc-validation.json"
for home in woodland-modern drawn-courtyard; do
  pdf="$scratch/exports/$home/drawings.pdf"
  pages="$(LC_ALL=C pdfinfo "$pdf" | awk '/^Pages:/ { print $2 }')"
  for (( page=1; page<=pages; page++ )); do
    target="$shots/$home-pdf-$page"
    if [[ ! -f "$target.png" || "$pdf" -nt "$target.png" ]]; then
      pdftoppm -f "$page" -l "$page" -singlefile -png -scale-to 1880 "$pdf" "$target.partial"
      mv "$target.partial.png" "$target.png"
    fi
  done
done
printf 'Exports in %s\nValidation and renders in %s\n' "$scratch/exports" "$shots"
