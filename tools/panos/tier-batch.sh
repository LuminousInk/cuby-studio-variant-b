#!/usr/bin/env bash
# Tiered panorama batch: render one kind of room for EVERY home before moving on, so any cut-off leaves each home with its best rooms. Resumable (finished stations are cache hits).
#   Run from the repo/worktree root after `run-batch.sh --export-only` (scene exports in $work/exports). Takes the shared Cycles lock per invocation.
set -u
root=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/../.." && pwd)
work=${CUBY_PANOS_WORK:-/tmp/cuby-shots/panorama-pipeline-1}
python=${CYCLES_PYTHON:-/tmp/cuby-render-venv/bin/python}
lock=${CUBY_PANOS_LOCK:-/home/user/wt/night/cpu-heavy.lock}
exports=$work/exports
export PYTHONDONTWRITEBYTECODE=1 OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=3 MKL_NUM_THREADS=3 CUBY_PUBLIC=0
cpus=$("$python" -c 'import os; print(",".join(map(str, sorted(os.sched_getaffinity(0))[:3])))')
tiers=("great,living" "kitchen" "primary" "bath" "bedroom,office" "terrace,deck,porch")
cd "$root" || exit 1
for t in "${tiers[@]}"; do
  for home in woodland-modern aspen modern-farmhouse desert-694 desert-1118 la-rebuild; do
    [[ -f "$exports/$home.json" ]] || continue
    echo "== tier [$t] $home $(date -Is)" >> "$work/batch.log"
    CUBY_PANOS_ONLY=$t flock "$lock" timeout --kill-after=30s 2h nice -n 10 taskset -c "$cpus" "$python" -u tools/panos/render.py "$home" "$exports" "$work/panoramas" --threads 3 --publish "$root/live/public/assets/panos" >> "$work/batch.log" 2>&1
  done
done
echo "Finished tier batch $(date -Is)" >> "$work/batch.log"
