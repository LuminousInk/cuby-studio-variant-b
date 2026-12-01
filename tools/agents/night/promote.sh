#!/usr/bin/env bash
# Dependency promoter for the night runner (the runner itself has no dependency support).
#   setsid nohup tools/agents/night/promote.sh > /dev/null 2>&1 < /dev/null &
# Reads tools/agents/night/pending.txt, lines of the form
#     task: dep1 dep2        (task is appended to queue.txt once every dep has state "merged")
#     task:                  (no dependency: promoted immediately)
# Lines starting with # and blank lines are ignored. A task already in queue.txt is never added twice.
# A dependency that ended "failed" blocks its dependants and is reported once in events.log.
set -u
N=/home/user/wt/night
AG=/home/user/cuby-src/tools/agents/night
PENDING=$AG/pending.txt
QUEUE=$AG/queue.txt
state() { cat "$N/$1.state" 2>/dev/null || echo none; }
while :; do
  [ -e "$N/STOP-PROMOTE" ] && exit 0
  while IFS= read -r line; do
    case "$line" in ''|'#'*) continue ;; esac
    task=${line%%:*}; deps=${line#*:}
    task=$(echo "$task" | tr -d ' ')
    grep -qx "$task" "$QUEUE" 2>/dev/null && continue
    ready=1
    for d in $deps; do
      s=$(state "$d")
      if [ "$s" = failed ] && [ ! -e "$N/$task.dep-failed-reported" ]; then
        echo "$(date -u +%FT%TZ) BLOCKED $task (dependency $d failed)" >> "$N/events.log"; touch "$N/$task.dep-failed-reported"
      fi
      [ "$s" = merged ] || ready=0
    done
    if [ "$ready" = 1 ]; then
      echo "$task" >> "$QUEUE"
      echo "$(date -u +%H:%M:%S) promoted $task" >> "$N/runner.log"
    fi
  done < "$PENDING"
  sleep 60
done
