#!/usr/bin/env bash
# Overnight health check and self-healing. Safe to run any time (idempotent). Prints a compact status.
#   bash tools/agents/night/health.sh
# - restarts the runner (MAX=5) and the dependency promoter if they are not running (a container restart kills all processes)
# - resumes Codex agents whose process died while their task state is "running" (at most 6 resumes per task)
# - warns about disk space and stale logs
set -u
N=/home/user/wt/night; AG=/home/user/cuby-src/tools/agents; QUEUE=$AG/night/queue.txt
state() { cat "$N/$1.state" 2>/dev/null || echo none; }
echo "== $(date -u +%FT%TZ) up: $(uptime -p) load: $(cut -d' ' -f1-3 /proc/loadavg) disk free: $(df -h /home | awk 'NR==2{print $4}') mem free: $(free -m | awk 'NR==2{print $7}')MB"

# runner
if ! pgrep -f "tools/agents/night/runner.sh" > /dev/null; then
  rm -f "$N/STOP"; (cd /home/user/cuby-src && MAX=5 setsid nohup tools/agents/night/runner.sh > /dev/null 2>&1 < /dev/null &); echo "restarted runner"
fi
if ! pgrep -f "tools/agents/night/promote.sh" > /dev/null; then
  rm -f "$N/STOP-PROMOTE"; (cd /home/user/cuby-src && setsid nohup tools/agents/night/promote.sh > /dev/null 2>&1 < /dev/null &); echo "restarted promoter"
fi

# agents
merged=0
for t in $(grep -vE '^\s*(#|$)' "$QUEUE"); do
  s=$(state "$t")
  case "$s" in
    running)
      log=/home/user/wt/$t.codex.log
      if pgrep -f "codex.*/home/user/wt/$t([^a-zA-Z0-9_-]|\$)" > /dev/null || pgrep -f "codex exec resume $(grep -m1 -oE 'session id: [0-9a-f-]+' "$log" 2>/dev/null | awk '{print $3}')" > /dev/null; then
        age=$(( ($(date +%s) - $(stat -c %Y "$log" 2>/dev/null || echo 0)) / 60 ))
        echo "  $t running (log idle ${age}m)"
      else
        if [ -e "/home/user/wt/$t.done" ]; then echo "  $t finished (runner will integrate)"; continue; fi
        n=$(cat "$N/$t.resumes" 2>/dev/null || echo 0)
        sid=$(grep -m1 -oE 'session id: [0-9a-f-]+' "$log" 2>/dev/null | awk '{print $3}')
        if [ "$n" -ge 6 ]; then echo "  $t DEAD, already resumed $n times: needs attention"
        elif [ -z "$sid" ]; then echo "  $t DEAD, no session id: needs attention"
        else echo $((n+1)) > "$N/$t.resumes"; "$AG/resume.sh" "$t" "$sid" > /dev/null; echo "  $t was dead: resumed (#$((n+1)))"; fi
      fi ;;
    merged) merged=$((merged+1)) ;;
    *) echo "  $t $s" ;;
  esac
done
echo "  ($merged tasks merged so far)"
echo "-- pending (deps not yet merged):"; grep -vE '^\s*(#|$)' "$AG/night/pending.txt" 2>/dev/null | while IFS= read -r l; do tsk=${l%%:*}; grep -qx "$tsk" "$QUEUE" || echo "  $l"; done
echo "-- last events:"; tail -n 4 "$N/events.log"
