#!/usr/bin/env bash
# Start a Codex agent on tools/agents/<task>.md in /home/user/wt/<task>, detached (no background time limit).
#   tools/agents/start.sh <task> [effort] [-i image ...]   → writes /home/user/wt/<task>.done when finished
t=$1; e=${2:-high}; shift 2 || true
wt=/home/user/wt/$t; log=/home/user/wt/$t.codex.log
rm -f /home/user/wt/$t.done
{ echo "Your worktree (current directory) is $wt; the app is in $wt/live. TASK=$t. Your brief (also at tools/agents/$t.md):"; echo; cat "$wt/tools/agents/$t.md"; } > "/home/user/wt/$t.prompt"
cd "$wt" && setsid nohup bash -c "timeout 14400 codex exec --sandbox workspace-write -c sandbox_workspace_write.network_access=true -c model_reasoning_effort='\"$e\"' --add-dir /tmp --add-dir /dev/shm --skip-git-repo-check -C '$wt' $* - < '/home/user/wt/$t.prompt' > '$log' 2>&1; echo \"exit \$?\" >> '$log'; touch /home/user/wt/$t.done" > /dev/null 2>&1 < /dev/null &
echo "started $t"
