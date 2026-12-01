#!/usr/bin/env bash
# Panorama batch supervisor (runs without the orchestrator). Restart-safe and idempotent.
#   setsid nohup tools/agents/night/auto-batch.sh > /dev/null 2>&1 < /dev/null &
# Waits until panorama-pipeline-1 AND furniture-populate-3 are merged, then runs tools/panos/run-batch.sh (resumable) inside its own worktree
# /home/user/wt/panorama-batch and registers it as an EXTERNAL task for the night runner: when the batch finishes it touches panorama-batch.done and the runner commits,
# syncs with main, gates and merges it (state "merged" releases the dependants stills-3 and so on).
set -u
N=/home/user/wt/night; MAIN=/home/user/cuby-src; T=panorama-batch; WT=/home/user/wt/$T
state() { cat "$N/$1.state" 2>/dev/null || echo none; }
case "$(state $T)" in merged|integrating|failed) exit 0 ;; esac
while :; do
  [ -e "$N/STOP-BATCH" ] && exit 0
  [ "$(state panorama-pipeline-1)" = merged ] && [ "$(state furniture-populate-3)" = merged ] && break
  sleep 120
done
if [ ! -f "$MAIN/tools/panos/run-batch.sh" ]; then
  echo "$(date -u +%FT%TZ) BLOCKED $T (tools/panos/run-batch.sh missing on main)" >> "$N/events.log"; exit 1
fi
if [ ! -d "$WT" ]; then
  git -C "$MAIN" worktree add -q -b "$T" "$WT" main 2>>"$N/runner.log" || git -C "$MAIN" worktree add -q "$WT" "$T" 2>>"$N/runner.log" || exit 1
  mkdir -p "$WT/live/node_modules"
  for e in "$MAIN"/live/node_modules/* "$MAIN"/live/node_modules/.bin; do ln -sfn "$e" "$WT/live/node_modules/$(basename "$e")"; done
  ln -sfn "$MAIN/assets-pipeline/node_modules" "$WT/assets-pipeline/node_modules"
fi
mkdir -p /tmp/cuby-shots/panorama-batch
cd "$WT" || exit 1
bash tools/panos/run-batch.sh >> /tmp/cuby-shots/panorama-batch/batch.log 2>&1
rc=$?
echo "$(date -u +%FT%TZ) batch finished rc=$rc" >> /tmp/cuby-shots/panorama-batch/batch.log
grep -qx "$T" "$MAIN/tools/agents/night/external.txt" 2>/dev/null || echo "$T" >> "$MAIN/tools/agents/night/external.txt"
touch "/home/user/wt/$T.done"
