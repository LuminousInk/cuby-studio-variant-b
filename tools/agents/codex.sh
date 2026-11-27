#!/usr/bin/env bash
# Run one Codex agent on a task brief in its own worktree.
#   tools/agents/codex.sh <task> [reasoning effort: low|medium|high|xhigh] [extra codex args, e.g. -i page.png]
t=$1; e=${2:-high}; shift 2 || true
wt=/home/user/wt/$t
log=/home/user/wt/$t.codex.log
{ echo "Your worktree (current directory) is $wt; the app is in $wt/live. TASK=$t. Your brief (also at tools/agents/$t.md):"; echo; cat "$wt/tools/agents/$t.md"; } |
  timeout "${CODEX_TIMEOUT:-14400}" codex exec --sandbox workspace-write -c sandbox_workspace_write.network_access=true \
    -c model_reasoning_effort="$e" --add-dir /tmp --add-dir /dev/shm --skip-git-repo-check -C "$wt" "$@" - > "$log" 2>&1
echo "exit $?" >> "$log"
