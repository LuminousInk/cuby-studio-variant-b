# Poly Haven glTFs reference JPG colour maps without alpha; the leaf/needle cut-outs live in separate
# "<part>_alpha" maps. Merge them into the packed models' colour textures (RGBA lossless-alpha WebP).
#   python3 fix_alpha.py <assets/models dir>
import json, os, sys, urllib.request, io
from PIL import Image

UA = {'User-Agent': 'Mozilla/5.0 (X11; Linux x86_64) Chrome/130'}
SRC = {
    'fir_big': 'fir_tree_01', 'fir_big_lo': 'fir_tree_01', 'pine_big': 'pine_tree_01', 'pine_big_lo': 'pine_tree_01',
    'fir_medium': 'fir_sapling_medium', 'fir_young': 'fir_sapling', 'pine_small': 'pine_sapling_small',
    'tree_small': 'tree_small_02', 'tree_small_lo': 'tree_small_02', 'searsia': 'searsia_lucida', 'othonna': 'othonna_cerarioides',
    'rooibos': 'wild_rooibos_bush', 'quiver_tree': 'quiver_tree_01', 'shrub_b': 'shrub_02', 'shrub_c': 'shrub_04',
    'grass_clump_a': 'grass_medium_01', 'grass_clump_b': 'grass_medium_02', 'fern': 'fern_02', 'moss': 'moss_01',
    'succulent': 'cheiridopsis_succulent', 'didelta': 'didelta_spinosa', 'lounge_chair': 'mid_century_lounge_chair',
}
CACHE = os.path.join(os.path.dirname(__file__), '.cache', 'alpha')
os.makedirs(CACHE, exist_ok=True)

def get(url):
    return urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=60).read()

files_cache = {}
def ph_files(asset):
    if asset not in files_cache:
        p = os.path.join(os.path.dirname(__file__), '.cache', 'ph', f'{asset}.json')
        files_cache[asset] = json.load(open(p)) if os.path.exists(p) else json.loads(get(f'https://api.polyhaven.com/files/{asset}'))
    return files_cache[asset]

def alpha_for(asset, material_name):
    files = ph_files(asset)
    part = material_name[len(asset):].strip('_') if material_name.startswith(asset) else material_name
    cands = [f'{part}_alpha', 'alpha', f'{part}_mask']
    # some assets name parts slightly differently (leaves/leaf, twigs/twig)
    for k in list(files.keys()):
        if k.endswith('_alpha') and (part.rstrip('s') in k or k.startswith(part[:4])): cands.append(k)
    for c in cands:
        if c in files and '1k' in files[c]:
            fmts = files[c]['1k']
            url = (fmts.get('png') or fmts.get('jpg') or next(iter(fmts.values())))['url']
            cp = os.path.join(CACHE, os.path.basename(url))
            if not os.path.exists(cp): open(cp, 'wb').write(get(url))
            return Image.open(cp).convert('L'), c
    return None, None

root = sys.argv[1]
for key, asset in SRC.items():
    jp = os.path.join(root, f'{key}.json')
    if not os.path.exists(jp): continue
    g = json.load(open(jp))
    changed = False
    for m in g.get('materials', []):
        if m.get('alphaMode') not in ('MASK', 'BLEND'): continue
        bc = m.get('pbrMetallicRoughness', {}).get('baseColorTexture')
        if not bc: continue
        img_uri = g['images'][g['textures'][bc['index']]['source'] if 'source' in g['textures'][bc['index']] else g['textures'][bc['index']]['extensions']['EXT_texture_webp']['source']]['uri']
        ip = os.path.join(root, img_uri)
        col = Image.open(ip)
        if col.mode == 'RGBA' and min(col.getchannel('A').getextrema()) < 250:
            continue  # already has a real alpha
        a, which = alpha_for(asset, m.get('name', ''))
        if a is None:
            print('  no alpha map for', key, m.get('name')); continue
        a = a.resize(col.size, Image.LANCZOS)
        rgba = col.convert('RGB').copy(); rgba.putalpha(a)
        rgba.save(ip, 'WEBP', quality=88, alpha_quality=100, method=5)
        m['alphaMode'] = 'MASK'; m['alphaCutoff'] = 0.42; m['doubleSided'] = True
        changed = True
        print(f'{key}: {m.get("name")} <- {which} ({img_uri})')
    if changed: json.dump(g, open(jp, 'w'))
