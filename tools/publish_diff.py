#!/usr/bin/env python3
"""Compare a built dist against the manifest of what is already published; print the Artifact `files` map for the
changed/new files (+ null for removed paths) and update the manifest.
   python3 tools/publish_diff.py <dist> <manifest.json> [--write]"""
import hashlib, json, os, sys
dist, man = sys.argv[1], sys.argv[2]
files = json.load(open(os.path.join(dist, 'files.json')))
cur = {p: hashlib.sha256(open(os.path.join(dist, '..', src), 'rb').read()).hexdigest() for p, src in files.items()}
old = json.load(open(man)) if os.path.exists(man) else {}
changed = sorted(p for p in cur if old.get(p) != cur[p])
removed = sorted(p for p in old if p not in cur)
BIN = {'.bin': 'application/wasm'}
out = {}
for p in changed:
    ext = os.path.splitext(p)[1]
    out[p] = {'from': p, 'contentType': BIN[ext]} if ext in BIN else p
for p in removed: out[p] = None
print(json.dumps(out, separators=(',', ':')))
print(f'# {len(changed)} changed, {len(removed)} removed, {sum(os.path.getsize(os.path.join(dist, p)) for p in changed)/1e6:.1f} MB', file=sys.stderr)
if '--write' in sys.argv: json.dump(cur, open(man, 'w'))
