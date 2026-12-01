import { createRequire } from 'node:module';
import { readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const live = join(here, '../../live');
const require = createRequire(join(live, 'package.json'));
const threeRoot = dirname(dirname(require.resolve('three')));
const threePackage = join(threeRoot, 'package.json');
const version = '0.187.0';
const installed = require(threePackage).version;
const manifest = require(join(live, 'package.json'));
if (installed !== version || manifest.dependencies.three !== '^' + version) {
  throw new Error(`Steel home requires three ${version} from live/node_modules (found ${installed})`);
}

const { rolldown } = await import(pathToFileURL(require.resolve('rolldown')));
const bundle = await rolldown({
  input: join(here, 'src/main.js'),
  resolve: { alias: { three: join(threeRoot, 'build/three.module.js') } },
  platform: 'browser',
});
try {
  const license = await readFile(join(threeRoot, 'LICENSE'), 'utf8');
  const { output: [chunk] } = await bundle.generate({
    format: 'iife',
    minify: true,
    banner: `/*! Cuby steel home in 3D. Includes three.js r187.\n${license.trim()}\n*/`,
  });
  const bytes = Buffer.byteLength(chunk.code);
  if (bytes > 800_000) throw new Error(`Steel home bundle exceeds 800 KB (${bytes} bytes)`);
  await writeFile(join(here, '../demo/public/js/steel3d.js'), chunk.code);
  console.log(`steel3d.js · ${bytes} bytes`);
} finally {
  await bundle.close();
}
