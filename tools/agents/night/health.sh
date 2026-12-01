#!/usr/bin/env bash
# Overnight health check + self-healing. Idempotent, compact output. Run: bash /home/user/cuby-src/tools/agents/night/health.sh
# - restarts the runner (MAX=5), dependency promoter and panorama supervisor after a container restart (a restart kills all processes)
# - resumes Codex agents that died, kills and resumes agents stuck for 90+ minutes, retries failed merges (2 repairs per task) with the gate log as the message
# - starts Gemini reviews of newly merged overnight tasks; frees disk when low
set -u
N=/home/user/wt/night; MAIN=/home/user/cuby-src; AG=$MAIN/tools/agents; QUEUE=$AG/night/queue.txt
TONIGHT="ui-luxury-1 furniture-populate-3 ui-sheet-fix-2 ui-motion-1 sky-landscape-3 terrain-real-1 panorama-pipeline-1 interior-life-1 stills-3 studio-site-2 walkthrough-720-1 final-qa-1 panorama-batch"
state() { cat "$N/$1.state" 2>/dev/null || echo none; }
sid_of() { grep -m1 -oE 'session id: [0-9a-f-]+' "/home/user/wt/$1.codex.log" 2>/dev/null | awk '{print $3}'; }
alive() { pgrep -f "codex.*/home/user/wt/$1([^a-zA-Z0-9_-]|\$)" > /dev/null || { local s; s=$(sid_of "$1"); [ -n "$s" ] && pgrep -f "codex exec resume $s" > /dev/null; }; }
free_gb=$(df -BG /home | awk 'NR==2{gsub("G","",$4); print $4}')
echo "== $(date -u +%H:%MZ) load $(cut -d' ' -f1 /proc/loadavg) disk ${free_gb}G mem $(free -m | awk 'NR==2{print $7}')MB"
if [ "${free_gb:-99}" -lt 6 ]; then rm -rf /tmp/cuby-dist/* /tmp/furniture-raw 2>/dev/null; echo "disk low: cleaned build outputs"; fi

{ [ -f "$N/runner.pid" ] && kill -0 "$(cat "$N/runner.pid")" 2>/dev/null; } || { rm -f "$N/STOP"; (cd $MAIN; MAX=4 setsid nohup tools/agents/night/runner.sh > /dev/null 2>&1 < /dev/null &); echo "restarted runner"; }
pgrep -f "tools/agents/night/promote.sh" > /dev/null || { rm -f "$N/STOP-PROMOTE"; (cd $MAIN; setsid nohup tools/agents/night/promote.sh > /dev/null 2>&1 < /dev/null &); echo "restarted promoter"; }
case "$(state panorama-batch)" in merged|integrating|failed) ;; *)
  pgrep -f "tools/agents/night/auto-batch.sh" > /dev/null || { (cd $MAIN; setsid nohup tools/agents/night/auto-batch.sh > /dev/null 2>&1 < /dev/null &); echo "started panorama supervisor"; } ;;
esac

merged=0
for t in $(grep -vE '^\s*(#|$)' "$QUEUE"); do
  s=$(state "$t"); log=/home/user/wt/$t.codex.log
  case "$s" in
    running)
      if alive "$t"; then
        age=$(( ($(date +%s) - $(stat -c %Y "$log" 2>/dev/null || echo 0)) / 60 ))
        if [ "$age" -gt 90 ] && [ ! -e "/home/user/wt/$t.done" ]; then
          sid=$(sid_of "$t"); n=$(cat "$N/$t.resumes" 2>/dev/null || echo 0)
          if [ -n "$sid" ] && [ "$n" -lt 6 ]; then pkill -f "codex.*/home/user/wt/$t([^a-zA-Z0-9_-]|\$)" 2>/dev/null; echo $((n+1)) > "$N/$t.resumes"; "$AG/resume.sh" "$t" "$sid" > /dev/null; echo "  $t stuck ${age}m: restarted (#$((n+1)))"; else echo "  $t running, log idle ${age}m"; fi
        else echo "  $t running (idle ${age}m)"; fi
      elif [ -e "/home/user/wt/$t.done" ]; then echo "  $t finished, runner integrating"
      else
        n=$(cat "$N/$t.resumes" 2>/dev/null || echo 0); sid=$(sid_of "$t")
        if [ "$n" -ge 6 ]; then echo "  $t DEAD after $n resumes: NEED_ME"
        elif [ -z "$sid" ]; then echo "  $t DEAD, no session: NEED_ME"
        else echo $((n+1)) > "$N/$t.resumes"; "$AG/resume.sh" "$t" "$sid" > /dev/null; echo "  $t was dead: resumed (#$((n+1)))"; fi
      fi ;;
    failed)
      case " $TONIGHT " in *" $t "*)
        r=$(cat "$N/$t.repairs" 2>/dev/null || echo 0); sid=$(sid_of "$t")
        if [ "$r" -lt 2 ] && [ -n "$sid" ] && [ -d "/home/user/wt/$t" ]; then
          echo $((r+1)) > "$N/$t.repairs"
          { echo "The runner could not merge your work into main. Latest runner events for you:"; grep " $t" "$N/events.log" | tail -n 3
            echo; echo "Tail of the gate log (/home/user/wt/night/$t.gate.log):"; tail -n 80 "$N/$t.gate.log" 2>/dev/null
            echo; echo "Fix whatever blocks the merge (merge conflicts, typecheck, tests, build, smoke test) in your worktree, complete any unfinished part of your brief, re-run the relevant checks, and end with the final report. Do not deploy or push."; } > "$N/$t.repair.md"
          rm -f "/home/user/wt/$t.done"; echo running > "$N/$t.state"; "$AG/resume-with.sh" "$t" "$sid" "$N/$t.repair.md" > /dev/null
          echo "  $t FAILED: auto-repair #$((r+1)) started"
        else echo "  $t FAILED (repairs used or no session): NEED_ME"; fi ;;
      *) : ;; esac ;;
    merged) merged=$((merged+1))
      case " $TONIGHT " in *" $t "*) [ -s "/tmp/cuby-shots/$t/gemini-verdict.md" ] || [ -e "$N/$t.review-started" ] || { touch "$N/$t.review-started"; (setsid nohup "$AG/night/review-merge.sh" "$t" > /dev/null 2>&1 < /dev/null &); echo "  $t merged: Gemini review started"; } ;; esac ;;
    none|integrating|waiting) case " $TONIGHT " in *" $t "*) echo "  $t $s" ;; esac ;;
  esac
done
echo "  ($merged merged)  pending: $(grep -vE '^\s*(#|$)' "$AG/night/pending.txt" 2>/dev/null | while IFS= read -r l; do x=${l%%:*}; grep -qx "$x" "$QUEUE" || printf '%s ' "$x"; done)"
seen=$(cat "$N/.digest-seen" 2>/dev/null || echo 0); total=$(wc -l < "$N/events.log"); [ "$total" -gt "$seen" ] && { echo "-- new events:"; tail -n +$((seen+1)) "$N/events.log"; echo "$total" > "$N/.digest-seen"; }
for t in $TONIGHT; do [ -s "/tmp/cuby-shots/$t/gemini-verdict.md" ] && [ ! -e "$N/$t.verdict-shown" ] && { touch "$N/$t.verdict-shown"; echo "-- Gemini verdict $t: $(grep -iE 'score|^1\.|^- ' "/tmp/cuby-shots/$t/gemini-verdict.md" | head -n 4 | cut -c1-220 | tr '\n' ' ')"; }; done
exit 0
