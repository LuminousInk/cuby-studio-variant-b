#!/usr/bin/env bash
# Heartbeat wrapper: runs the health check with a time limit and prints at most 25 lines. Used by the scheduled heartbeats (every 20 minutes,
# which also keeps the container alive: it is reclaimed after about 30 minutes without activity, killing every agent).
cd /home/user/cuby-src || exit 1
timeout 80 bash tools/agents/night/health.sh 2>&1 | head -n 25
exit 0
