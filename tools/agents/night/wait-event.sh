#!/usr/bin/env bash
# Block until the night runner logs a new event (merge/failure/waiting); print the new lines.
E=/home/user/wt/night/events.log; S=/home/user/wt/night/.seen
touch "$E" "$S"
while :; do
  n=$(wc -l < "$E"); s=$(cat "$S" 2>/dev/null || echo 0); s=${s:-0}
  if [ "$n" -gt "$s" ]; then tail -n +"$((s+1))" "$E"; echo "$n" > "$S"; exit 0; fi
  sleep 30
done
