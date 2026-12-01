#!/usr/bin/env bash
# Resume an interrupted Codex agent session, detached from the calling shell (no background time limit).
#   tools/agents/resume.sh <task> <session-id>      → writes /home/user/wt/<task>.done when finished
t=$1; sid=$2
wt=/home/user/wt/$t; log=/home/user/wt/$t.codex.log
rm -f /home/user/wt/$t.done
echo "--- resumed $(date -u)" >> "$log"
( cd "$wt" && setsid nohup bash -c "echo 'You were stopped by a process time limit. Continue your task from where you left off (git status / git diff in your worktree show your progress), finish it completely, verify it as the brief says, and end with the final report.' | timeout 14400 codex exec resume $sid -c sandbox_mode='\"workspace-write\"' -c sandbox_workspace_write.network_access=true -c 'sandbox_workspace_write.writable_roots=[\"/tmp\",\"/dev/shm\"]' -c model_reasoning_effort='\"high\"' - >> '$log' 2>&1; echo \"exit \$?\" >> '$log'; touch /home/user/wt/$t.done" ) > /dev/null 2>&1 < /dev/null &
echo "resumed $t"
