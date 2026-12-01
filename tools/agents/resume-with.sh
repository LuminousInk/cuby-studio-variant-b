#!/usr/bin/env bash
# Resume an interrupted Codex agent session with a custom message, detached from the calling shell.
#   tools/agents/resume-with.sh <task> <session-id> <message-file>    -> writes /home/user/wt/<task>.done when finished
t=$1; sid=$2; msg=$(realpath "$3")
wt=/home/user/wt/$t; log=/home/user/wt/$t.codex.log
rm -f /home/user/wt/$t.done
echo "--- resumed with message $(date -u)" >> "$log"
( cd "$wt" && setsid nohup bash -c "cat '$msg' | timeout 14400 codex exec resume $sid -c sandbox_mode='\"workspace-write\"' -c sandbox_workspace_write.network_access=true -c 'sandbox_workspace_write.writable_roots=[\"/tmp\",\"/dev/shm\"]' -c model_reasoning_effort='\"high\"' - >> '$log' 2>&1; echo \"exit \$?\" >> '$log'; touch /home/user/wt/$t.done" ) > /dev/null 2>&1 < /dev/null &
echo "resumed $t with $msg"
