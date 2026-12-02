#!/usr/bin/env bash
# Night runner: keeps Codex agents busy on the task queue, integrates finished work into main behind a quality gate.
#   setsid nohup tools/agents/night/runner.sh > /dev/null 2>&1 &
# State lives in /home/user/wt/night: <task>.state (queued|running|waiting|integrating|merged|failed), runner.log,
# events.log (one line per merge/failure — the orchestrator watches this), <task>.gate.log, main-fails.txt.
set -u
N=/home/user/wt/night; mkdir -p "$N"
MAIN=/home/user/cuby-src
AG=$MAIN/tools/agents
MAX=${MAX:-3}
QUEUE=$AG/night/queue.txt
EXT_FILE=$AG/night/external.txt          # tasks started outside the runner, integrated when their .done appears
EXCL=(':!assets-pipeline/node_modules' ':!tools/agents/codex.sh')

log()   { echo "$(date -u +%H:%M:%S) $*" >> "$N/runner.log"; }
event() { echo "$(date -u +%FT%TZ) $*" >> "$N/events.log"; log "EVENT $*"; }
state() { cat "$N/$1.state" 2>/dev/null || echo none; }
setst() { echo "$2" > "$N/$1.state"; }

mkwt() {  # fresh worktree for task $1 from current main, with a private node_modules of symlinks
  local t=$1 wt=/home/user/wt/$1
  [ -d "$wt" ] && return 0
  git -C "$MAIN" worktree add -q -b "$t" "$wt" main 2>>"$N/runner.log" || git -C "$MAIN" worktree add -q "$wt" "$t" 2>>"$N/runner.log" || return 1
  mkdir -p "$wt/live/node_modules"
  for e in "$MAIN"/live/node_modules/* "$MAIN"/live/node_modules/.bin; do ln -sfn "$e" "$wt/live/node_modules/$(basename "$e")"; done
  ln -sfn "$MAIN/assets-pipeline/node_modules" "$wt/assets-pipeline/node_modules"
}

codex_run() {  # codex_run <task> <prompt-file>  (new session in the task's worktree, blocking)
  local t=$1 p=$2 wt=/home/user/wt/$1
  (cd "$wt" && timeout 7200 codex exec --sandbox workspace-write -c sandbox_workspace_write.network_access=true \
     -c model_reasoning_effort='"high"' --add-dir /tmp --add-dir /dev/shm --skip-git-repo-check -C "$wt" - < "$p" \
     >> "/home/user/wt/$t.codex.log" 2>&1)
}

sid_of() { grep -m1 -oE "session id: [0-9a-f-]+" "/home/user/wt/$1.codex.log" 2>/dev/null | awk '{print $3}'; }

start_task() {
  local t=$1
  mkwt "$t" || { setst "$t" failed; event "FAILED $t (worktree)"; return; }
  "$AG/start.sh" "$t" high >> "$N/runner.log" 2>&1
  setst "$t" running; log "started $t"
}

commit_wt() {  # commit whatever the agent left in the worktree
  local t=$1 wt=/home/user/wt/$1
  git -C "$wt" add -A -- . "${EXCL[@]}" >/dev/null 2>&1
  git -C "$wt" commit -q -m "$t: agent work (Codex)

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01LtUtT8LEjf3VH3nkRWyaCt" >/dev/null 2>&1 || true
}

sync_main() {  # merge main into the task branch; Codex resolves conflicts if any
  local t=$1 wt=/home/user/wt/$1
  # untracked copies of files that main now tracks (e.g. helper scripts copied in by hand) would block the merge
  git -C "$wt" ls-files --others --exclude-standard | while read -r f; do
    git -C "$MAIN" cat-file -e "main:$f" 2>/dev/null && rm -f "$wt/$f"
  done
  git -C "$wt" merge -q --no-edit main >>"$N/runner.log" 2>&1 && return 0
  local files; files=$(git -C "$wt" diff --name-only --diff-filter=U)
  [ -z "$files" ] && { git -C "$wt" merge --abort 2>/dev/null; return 1; }
  log "$t: merge conflicts in $(echo $files | tr '\n' ' ') — asking Codex"
  cat > "$N/$t.resolve.md" <<EOF
You are in the git worktree $wt (branch $t). Merging the latest main into it produced conflicts in:
$files
Read tools/agents/COMMON.md for project rules. Resolve every conflict so BOTH sides' features keep working (read both
versions and the surrounding code; golden JSON files under live/src/test/golden: regenerate them by deleting the file and
re-running its test). Remove all conflict markers, then run \`cd live && npx tsc -b\` and the tests related to the
conflicted files. Do NOT run git add/commit — the runner commits after you. End with a short summary.
EOF
  codex_run "$t" "$N/$t.resolve.md"
  if grep -rlE '^(<<<<<<<|>>>>>>>) ' $(git -C "$wt" diff --name-only --diff-filter=U | sed "s|^|$wt/|") 2>/dev/null | grep -q .; then
    git -C "$wt" merge --abort 2>/dev/null; return 1
  fi
  git -C "$wt" add -A -- . "${EXCL[@]}" >/dev/null 2>&1
  git -C "$wt" commit -q --no-edit >/dev/null 2>&1
  [ -z "$(git -C "$wt" diff --name-only --diff-filter=U)" ] && ! git -C "$wt" rev-parse -q --verify MERGE_HEAD >/dev/null
}

gate() (  # typecheck, full tests (no new failures vs main), build, headed smoke test with zero console errors
  local t=$1 wt=/home/user/wt/$1 g=$N/$1.gate.log
  : > "$g"
  ( cd "$wt/live" && npx tsc -b ) >> "$g" 2>&1 || { echo "GATE: typecheck failed" >> "$g"; return 1; }
  ( cd "$wt/live" && timeout 3000 npx vitest run ) > "$N/$t.vitest.log" 2>&1
  sed 's/\x1b\[[0-9;]*m//g' "$N/$t.vitest.log" | grep -E '^ FAIL ' | sed 's/ [0-9]*ms$//' | sort -u > "$N/$t.fails"
  local newf; newf=$(comm -13 <(sort -u "$N/main-fails.txt" 2>/dev/null) "$N/$t.fails")
  if [ -n "$newf" ]; then { echo "GATE: new test failures:"; echo "$newf"; sed 's/\x1b\[[0-9;]*m//g' "$N/$t.vitest.log" | grep -A25 -E '^ FAIL ' | head -150; } >> "$g"; return 1; fi
  # The low-disk health check sweeps /tmp/cuby-dist even while the viewer is running.
  local dist
  dist=$(mktemp -d "/tmp/cuby-gate-$t.XXXXXXXX") 2>> "$g" || { echo "GATE: could not create build directory" >> "$g"; return 1; }
  trap 'rm -rf -- "$dist"' EXIT
  trap 'exit 130' INT
  trap 'exit 143' TERM
  ( cd "$wt/live" && npx vite build --outDir "$dist" --emptyOutDir ) >> "$g" 2>&1 || { echo "GATE: build failed" >> "$g"; return 1; }
  local ok=0
  for run in "aspen hero --phone --q low" "woodland-modern great --phone --q medium" "la-rebuild aerial --phone --q medium"; do
    set -- $run; local home=$1 view=$2; shift 2
    local smoke="$N/$t.smoke-$home.json"
    if ! rm -f "$smoke"; then
      echo "GATE: could not clear old smoke report for $home $view" >> "$g"
      ok=1
      continue
    fi
    if ! xvfb-run -a -s "-screen 0 1600x1000x24" node "$wt/tools/view.cjs" --dist "$dist" --home "$home" --view "$view" "$@" \
      --settle 6000 --fps 300 --shot "/tmp/cuby-shots/gate-$t-$home-$view.png" --json "$smoke" > /dev/null 2>> "$g"; then
      echo "GATE: viewer command failed for $home $view" >> "$g"
      ok=1
    fi
    if [ ! -f "$smoke" ]; then  # one retry: software-GL viewer runs occasionally die under memory pressure
      sleep 20
      xvfb-run -a -s "-screen 0 1600x1000x24" node "$wt/tools/view.cjs" --dist "$dist" --home "$home" --view "$view" "$@" \
        --settle 6000 --fps 300 --shot "/tmp/cuby-shots/gate-$t-$home-$view.png" --json "$smoke" > /dev/null 2>> "$g" && ok=0
    fi
    if [ ! -f "$smoke" ]; then
      echo "GATE: viewer did not write a smoke report for $home $view" >> "$g"
      ok=1
      continue
    fi
    python3 - "$smoke" >> "$g" 2>&1 <<'PY' || ok=1
import json, sys
d = json.load(open(sys.argv[1]))
bad = [l for l in d.get('log', []) if l.startswith('[error]') or l.startswith('[pageerror]')]
bad = [l for l in bad if 'Failed to load resource' not in l or '404' in l]
if not d.get('ready') or bad or d.get('missing'):
    print('GATE smoke', sys.argv[1], 'ready=', d.get('ready'), 'missing=', d.get('missing'), 'errors=', bad[:6]); sys.exit(1)
PY
  done
  [ $ok -eq 0 ] || { echo "GATE: smoke test failed" >> "$g"; return 1; }
  echo "GATE: passed" >> "$g"; return 0
)

fix_attempt() {  # one Codex repair pass with the gate output
  local t=$1 wt=/home/user/wt/$1
  { echo "The integration gate failed for your branch $t (worktree $wt). Gate output:"; echo; tail -c 6000 "$N/$t.gate.log"; echo;
    echo "Fix the cause properly (don't weaken or skip tests; regenerate golden files only where your change intends it),"
    echo "re-run the failing checks yourself (tsc, the failing vitest files, vite build, the view.cjs smoke command), and"
    echo "stop when they pass. Do not run git add/commit. End with a short summary."; } > "$N/$t.fix.md"
  local sid; sid=$(sid_of "$t")
  if [ -n "$sid" ]; then
    (cd "$wt" && timeout 7200 codex exec resume "$sid" -c sandbox_mode='"workspace-write"' -c sandbox_workspace_write.network_access=true \
       -c 'sandbox_workspace_write.writable_roots=["/tmp","/dev/shm"]' -c model_reasoning_effort='"high"' - < "$N/$t.fix.md" >> "/home/user/wt/$t.codex.log" 2>&1)
  else codex_run "$t" "$N/$t.fix.md"; fi
  commit_wt "$t"
}

merge_main() {
  local t=$1
  (
    flock 9
    git -C "$MAIN" merge -q --no-ff -m "Merge $t (night runner, gated)

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01LtUtT8LEjf3VH3nkRWyaCt" "$t" >> "$N/runner.log" 2>&1 || { git -C "$MAIN" merge --abort 2>/dev/null; exit 1; }
    cp "$N/$t.fails" "$N/main-fails.txt"
  ) 9> "$N/main.lock"
}

limited() {  # did the agent stop because of a usage/rate limit or a timeout?
  local l=/home/user/wt/$1.codex.log
  tail -3 "$l" | grep -qE '^exit (124|[1-9])' && tail -40 "$l" | grep -qiE 'usage limit|rate.?limit|too many requests|exit 124'
}

integrate() {
  local t=$1
  echo "$BASHPID" > "$N/$t.integrate.pid"
  setst "$t" integrating; rm -f "/home/user/wt/$t.done"
  if limited "$t"; then
    setst "$t" waiting; echo $(( $(date +%s) + 1800 )) > "$N/$t.retry"; event "WAITING $t (limit/timeout; resume in 30 min)"; return
  fi
  commit_wt "$t"
  if [ -z "$(git -C "$MAIN" log --oneline "main..$t" 2>/dev/null)" ]; then setst "$t" failed; event "FAILED $t (no changes)"; return; fi
  (
    flock 8
    local tries=0
    while :; do
      sync_main "$t" || { setst "$t" failed; event "FAILED $t (merge conflicts unresolved)"; exit 0; }
      if gate "$t"; then
        if merge_main "$t"; then setst "$t" merged; event "MERGED $t"; exit 0; fi
        log "$t: main moved during merge, re-syncing"; continue
      fi
      tries=$((tries+1))
      [ $tries -gt 1 ] && { setst "$t" failed; event "FAILED $t (gate) — see $N/$t.gate.log"; exit 0; }
      log "$t: gate failed, repair attempt"; fix_attempt "$t"
    done
  ) 8> "$N/gate.lock"
  # Free the agent's build outputs. Each gate run removes its own build on exit.
  rm -rf "/tmp/cuby-dist/$t" /tmp/cuby-dist/"$t"-* 2>/dev/null
  [ "$(state "$t")" = merged ] && git -C "$MAIN" worktree remove --force "/home/user/wt/$t" >>"$N/runner.log" 2>&1
}

resume_waiting() {
  local t=$1 sid; sid=$(sid_of "$t")
  [ -n "$sid" ] || { setst "$t" failed; event "FAILED $t (no session to resume)"; return; }
  "$AG/resume.sh" "$t" "$sid" >> "$N/runner.log" 2>&1; setst "$t" running; log "resumed $t"
}

log "runner start (MAX=$MAX)"
echo $$ > "$N/runner.pid"
touch "$N/events.log"
while :; do
  [ -e "$N/STOP" ] && { log "STOP file present, exiting"; exit 0; }
  tasks="$(cat "$EXT_FILE" 2>/dev/null) $(grep -vE '^\s*(#|$)' "$QUEUE" 2>/dev/null)"
  running=0
  for t in $tasks; do
    s=$(state "$t")
    case "$s" in
      running) [ -e "/home/user/wt/$t.done" ] && { setst "$t" integrating; integrate "$t" & }; running=$((running+1)) ;;
      integrating)  # a container restart kills the integration subshell: detect a dead one and run it again
        pidf="$N/$t.integrate.pid"
        if [ -f "$pidf" ] && ! kill -0 "$(cat "$pidf")" 2>/dev/null; then log "$t: integration process died, retrying"; touch "/home/user/wt/$t.done"; setst "$t" running; fi
        running=$((running+1)) ;;
      waiting) [ "$(date +%s)" -ge "$(cat "$N/$t.retry" 2>/dev/null || echo 0)" ] && { resume_waiting "$t"; running=$((running+1)); } ;;
      none) grep -qx "$t" "$EXT_FILE" 2>/dev/null && { setst "$t" running; running=$((running+1)); } ;;
    esac
  done
  for t in $(grep -vE '^\s*(#|$)' "$QUEUE" 2>/dev/null); do
    [ $running -ge $MAX ] && break
    [ "$(state "$t")" = none ] || continue
    [ -e "$N/HOLD" ] && break
    start_task "$t"; running=$((running+1))
  done
  sleep 30
done
