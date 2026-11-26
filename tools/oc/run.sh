#!/usr/bin/env bash
# Cheap agent: run an OpenCode CLI task on OpenCode Go DeepSeek (or GLM) inside live/.
#   tools/oc/run.sh <name> <model: deepseek|glm> <task-file.md>
# The task text stays in the file (long multi-line prompts break the CLI's argument parser).
# The Go key is fetched at run time into this process's environment only, never written to disk.
set -euo pipefail
name=$1; model=$2; task=$(realpath "$3")
here=$(cd "$(dirname "$0")" && pwd)
cd "$here/../../live"
export OC_GO_KEY="$(cd .. && node -e "import('./tools/llm.mjs').then(m=>process.stdout.write(m.getToken()))")"
log="$here/$name.log"
timeout "${OC_TIMEOUT:-3600}" opencode run -m "cubygo/$model" "Read the task file $task with your read tool and carry out every instruction in it exactly. Work in the current directory." < /dev/null > "$log" 2>&1 || echo "exit $?" >> "$log"
echo "done $name" >> "$log"
