#!/usr/bin/env bash
# Wait up to $1 seconds (default 540) for a new line in events.log, then run the heartbeat (health check) and print its digest.
# One tool call of this script every ~9 minutes inside a single long turn keeps the container alive (it is reclaimed when the session is idle).
E=/home/user/wt/night/events.log; n0=$(wc -l < "$E"); t0=$(date +%s)
while [ $(( $(date +%s) - t0 )) -lt "${1:-540}" ]; do
  [ "$(wc -l < "$E")" -gt "$n0" ] && break
  sleep 10
done
bash /home/user/cuby-src/tools/agents/night/beat.sh
