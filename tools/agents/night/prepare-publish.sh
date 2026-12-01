#!/usr/bin/env bash
# Build the artifact, prune unreferenced pack models, compute the publish diff and split it into publish-sized chunks.
#   bash tools/agents/night/prepare-publish.sh        (takes a few minutes; holds the main lock only while building)
# Writes /tmp/pub/chunk-N.json (JSON list of {"path": ...} for added/changed files, each chunk <= 200 entries and <= 50 MB) and /tmp/pub/removals.json (map path -> null).
# Prints a summary. The orchestrator then calls Artifact publish once per chunk with files = the chunk content (list form), and once at the end with the removals map.
set -u
M=/home/user/cuby-src
mkdir -p /tmp/pub; rm -f /tmp/pub/chunk-*.json /tmp/pub/removals.json
(
  flock 9
  # OVERLAY_PANOS=1: temporarily copy the in-progress Cycles panoramas from the panorama-batch worktree into live/public so the build catalogs them
  # (partial catalogs keep legacy stations for the rest). Only when main has not integrated them yet; the overlay is removed right after the build, still under the lock.
  PANOSRC=/home/user/wt/panorama-batch/live/public/assets/panos; OVERLAY=0
  if [ "${OVERLAY_PANOS:-0}" = 1 ] && [ -d "$PANOSRC" ] && [ -z "$(git -C $M ls-files live/public/assets/panos | head -1)" ]; then
    rm -rf $M/live/public/assets/panos; mkdir -p $M/live/public/assets/panos && cp -a $PANOSRC/. $M/live/public/assets/panos/ && OVERLAY=1 && echo "overlaid panoramas: $(find $M/live/public/assets/panos -name '*.webp' | wc -l)"
  fi
  cd $M/live && rm -rf dist && npx vite build 2>&1 | tail -1
  if [ $OVERLAY = 1 ]; then rm -rf $M/live/public/assets/panos; fi
  python3 - <<'EOF'
import json,glob,os
packs=[]
for f in glob.glob('src/furniture/packs/*.json'):
    packs += [e['key'] for e in json.load(open(f))]
used=set()
for v in json.load(open('src/furniture/assetModels.json')).values():
    for e in v: used.add(e['key'])
n=0
for k in packs:
    if k in used: continue
    for suf in ('','-lod50'):
        p=f'dist/assets/models/{k}{suf}.json'
        if os.path.exists(p): os.remove(p); n+=1
print('pruned unreferenced pack files:',n)
EOF
  python3 $M/tools/artifactize.py dist
) 9> /home/user/wt/night/main.lock
cd $M && python3 tools/publish_diff.py live/dist /home/user/wt/night/published.json > /tmp/pub/diff.json 2> /tmp/pub/diff.err
cat /tmp/pub/diff.err | tail -1
python3 - <<'EOF'
import json,os
d=json.load(open('/tmp/pub/diff.json'))
root='/home/user/cuby-src/live/dist/'
ch=[(k) for k,v in d.items() if v is not None]
rm={k:None for k,v in d.items() if v is None}
json.dump(rm,open('/tmp/pub/removals.json','w'))
chunks=[];cur=[];size=0
for k in sorted(ch):
    s=os.path.getsize(root+k)
    if cur and (len(cur)>=200 or size+s>50e6):
        chunks.append(cur);cur=[];size=0
    cur.append(k);size+=s
if cur: chunks.append(cur)
for i,c in enumerate(chunks,1):
    json.dump([{'path':k} for k in c],open(f'/tmp/pub/chunk-{i}.json','w'))
tot=sum(os.path.getsize(root+k) for k in ch)
print(f'changed/added {len(ch)} files ({tot/1e6:.1f} MB) in {len(chunks)} chunk(s); removals {len(rm)}')
# page.html must be republished with every publish: it is the file_path itself
EOF
ls /tmp/pub/
