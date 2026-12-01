#!/usr/bin/env bash
# Run from any directory. For an unattended bake, prefix with nohup and append &.
set -euo pipefail

root=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/../.." && pwd)
work=${CUBY_PANOS_WORK:-/tmp/cuby-shots/panorama-pipeline-1}
python=${CYCLES_PYTHON:-/tmp/cuby-render-venv/bin/python}
lock=${CUBY_PANOS_LOCK:-/home/user/wt/night/cpu-heavy.lock}
mode=${1:---all}
case "$mode" in
  --all|--proof|--export-only) ;;
  *) echo 'Usage: tools/panos/run-batch.sh [--all|--proof|--export-only]' >&2; exit 2 ;;
esac

mkdir -p "$work"
exec >>"$work/batch.log" 2>&1
export PYTHONDONTWRITEBYTECODE=1
export OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=3 MKL_NUM_THREADS=3

if [[ ${2:-} != --locked && "$mode" != --export-only ]]; then
  echo "Waiting for Cycles lock $lock ($(date -Is))"
  exec flock "$lock" timeout --kill-after=30s 5h nice -n 10 "$0" "$mode" --locked
fi

# Keep the export pair and completion manifest single-writer even during export-only checks.
exec 9>"$work/work.lock"
flock -n 9 || { echo "A panorama job already owns $work"; exit 1; }
cd "$root"
echo "Starting $mode ($(date -Is))"
export CUBY_PUBLIC=0
dist="$work/dist"
exports="$work/exports"
(cd live && node_modules/.bin/vite build --outDir "$dist" --emptyOutDir)
catalog="$root/tools/panos/stations.json"
status=0
CUBY_CAPTURE_OUTPUT="$exports" node tools/render-presentation.cjs "$dist" --panos "$catalog" || status=1
if [[ "$mode" == --export-only ]]; then exit "$status"; fi

cpus=$("$python" -c 'import os; print(",".join(map(str, sorted(os.sched_getaffinity(0))[:3])))')
IFS=, read -r -a cpu_list <<< "$cpus"
args=(--threads "${#cpu_list[@]}")
if [[ "$mode" == --proof ]]; then
  args+=(--proof)
else
  args+=(--publish "$root/live/public/assets/panos")
fi

for home in $(node -e 'console.log(Object.keys(require(process.argv[1])).join(" "))' "$catalog"); do
  [[ -f "$exports/$home.json" ]] || continue
  taskset -c "$cpus" "$python" -u tools/panos/render.py "$home" "$exports" "$work/panoramas" "${args[@]}" || status=1
done
echo "Finished $mode with status $status ($(date -Is))"
exit "$status"
