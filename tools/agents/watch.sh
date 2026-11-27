#!/usr/bin/env bash
# Block until some agent writes /home/user/wt/<task>.done that hasn't been reported yet; print its name.
touch /home/user/wt/.reported
while true; do
  for f in /home/user/wt/*.done; do
    [ -e "$f" ] || continue
    t=$(basename "$f" .done)
    grep -qx "$t" /home/user/wt/.reported || { echo "$t" >> /home/user/wt/.reported; echo "DONE: $t"; exit 0; }
  done
  sleep 20
done
