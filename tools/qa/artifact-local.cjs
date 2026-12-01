// node tools/qa/artifact-local.cjs /tmp/production-dist [site]
const fs = require('node:fs');
const path = require('node:path');

const [dist, site = path.join(__dirname, '../../site')] = process.argv.slice(2);
if (!dist || !fs.existsSync(path.join(dist, 'index.html'))) {
  console.error('Usage: node tools/qa/artifact-local.cjs <built app directory> [site directory]');
  process.exit(1);
}

const remote = /^(?:[a-z][\w+.-]*:)?\/\//i;
const checks = [
  ['Google Fonts host', /fonts\.(?:googleapis|gstatic)\.com/i],
  ['remote CSS import', /@import\s+(?:url\(\s*)?['"]?\s*(?:[a-z][\w+.-]*:)?\/\//i],
  ['remote JavaScript import', /\b(?:import\s*\(\s*|(?:import|from)\s*)['"](?:[a-z][\w+.-]*:)?\/\//i],
  ['remote script or stylesheet assignment', /\b(?:src|href)\s*=\s*['"](?:[a-z][\w+.-]*:)?\/\/[^'"\s]+\.(?:m?js|css)(?=[?'"])/i],
];
const issues = [];

function attribute(tag, name) {
  const values = new RegExp(`\\s${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i').exec(tag);
  return (values?.[1] ?? values?.[2] ?? values?.[3] ?? '').trim();
}

function scan(root, dir = root) {
  let count = 0;
  for (const file of fs.readdirSync(dir, { withFileTypes: true })) {
    const filename = path.join(dir, file.name);
    if (file.isDirectory()) {
      count += scan(root, filename);
      continue;
    }
    if (!file.isFile()) continue;
    const extension = path.extname(file.name).toLowerCase();
    const fail = (reason) => issues.push(`${filename}: ${reason}`);
    if (extension === '.wasm') fail('WebAssembly binary');
    if (!['.html', '.htm', '.css', '.js', '.mjs', '.cjs', '.svg'].includes(extension)) continue;
    count++;
    const content = fs.readFileSync(filename, 'utf8').replaceAll('\\/', '/');
    for (const [reason, pattern] of checks) if (pattern.test(content)) fail(reason);
    for (const [tag, kind] of content.matchAll(/<(script|link)\b(?:[^"'<>]|"[^"]*"|'[^']*')*>/gi)) {
      if (kind.toLowerCase() === 'script') {
        if (remote.test(attribute(tag, 'src'))) fail('remote <script>');
      } else if (/\b(stylesheet|modulepreload)\b/i.test(attribute(tag, 'rel')) ||
        /^(style|script)$/i.test(attribute(tag, 'as'))) {
        if (remote.test(attribute(tag, 'href'))) fail('remote stylesheet or script preload');
      }
    }
  }
  return count;
}

for (const root of [dist, site]) console.log(`Scanned ${scan(root)} HTML, CSS, JavaScript and SVG files in ${root}`);
if (issues.length) {
  for (const issue of issues) console.error(issue);
  process.exitCode = 1;
} else {
  console.log('PASS: no Google Fonts hosts, remote scripts or stylesheets, or .wasm files.');
}
