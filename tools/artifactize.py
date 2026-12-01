# Turn the Vite build into an Artifact page: page content only (the publisher adds the document skeleton),
# with the CSS inlined and the JS and fonts kept as published files.
import re, sys, os, json
dist = sys.argv[1]
html = open(os.path.join(dist, 'index.html')).read()
css_href = re.search(r'<link rel="stylesheet"[^>]*href="\./(assets/[^"]+\.css)"', html).group(1)
js_src = re.search(r'<script type="module"[^>]*src="\./(assets/[^"]+\.js)"', html).group(1)
css = open(os.path.join(dist, css_href)).read()
# The CSS originally resolves local fonts relative to its own directory.
css_dir = os.path.dirname(css_href)
css = re.sub(r'''(url\(["']?)\./(?=[\w.-]+\.woff2["']?\))''', rf'\g<1>./{css_dir}/', css)
page = f'''<title>Cuby Live</title>
<link rel="artifact-thumbnail" href="thumb.jpg">
<meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover">
<meta name="theme-color" content="#0b0d0c">
<style>
html,body{{height:100%;margin:0;background:#0b0d0c;color-scheme:dark;overflow:hidden}}
#root{{height:100%}}
{css}
</style>
<div id="root"></div>
<script type="module" crossorigin src="./{js_src}"></script>
'''
open(os.path.join(dist, 'page.html'), 'w').write(page)
files = {}
for root, _, names in os.walk(os.path.join(dist, 'assets')):
    for n in names:
        p = os.path.join(root, n)
        rel = os.path.relpath(p, dist)
        if rel == css_href: continue
        files[rel] = os.path.relpath(p, os.getcwd())
json.dump(files, open(os.path.join(dist, 'files.json'), 'w'), indent=0)
tot = sum(os.path.getsize(os.path.join(dist, k)) for k in files)
print('page.html', len(page), 'bytes; files', len(files), 'total', round(tot/1e6,1), 'MB')
