// Load the same TypeScript model and catalog used in Vite, with Node's type stripper.
import { registerHooks, stripTypeScriptTypes } from 'node:module'
import { existsSync, readFileSync, readdirSync, realpathSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

export const ROOT = realpathSync(fileURLToPath(new URL('../../', import.meta.url)))
const src = pathToFileURL(join(ROOT, 'live', 'src') + '/').href

registerHooks({
  resolve(specifier, context, next) {
    if (specifier.startsWith('.') && context.parentURL?.startsWith(src)) {
      const url = new URL(specifier, context.parentURL)
      for (const candidate of [url.href + '.ts', url.href + '/index.ts']) {
        if (existsSync(fileURLToPath(candidate))) return next(candidate, context)
      }
    }
    return next(specifier, context)
  },
  load(url, context, next) {
    if (!url.startsWith(src) || !url.endsWith('.ts')) return next(url, context)
    const file = fileURLToPath(url)
    let source = readFileSync(file, 'utf8')
    const imports = []
    // These are the static, eager globs in our source. Tool arguments cannot influence module paths.
    if (['furniture/catalog.ts', 'model/homes/index.ts'].some((name) => url === src + name)) source = source.replace(/import\.meta\.glob\('(\.[^']+)', \{ eager: true(?:, import: 'default')? \}\)/g, (match, pattern) => {
      const suffix = pattern.endsWith('.json') ? '.json' : '.ts'
      const prefix = pattern.slice(0, pattern.lastIndexOf('/') + 1)
      const files = pattern.includes('*')
        ? readdirSync(join(dirname(file), prefix)).filter((name) => name.endsWith(suffix) && name !== 'index.ts')
        : [pattern.slice(prefix.length)]
      const entries = files.map((name) => {
        const ref = `glob${imports.length}`
        const relative = prefix + name
        imports.push(suffix === '.json' ? `import ${ref} from ${JSON.stringify(relative)} with { type: 'json' };` : `import * as ${ref} from ${JSON.stringify(relative)};`)
        return `${JSON.stringify(relative)}:${ref}`
      })
      return `({${entries.join(',')}})`
    })
    source = (imports.join('\n') + '\n' + source).replaceAll('import.meta.env.DEV', 'false')
      .replaceAll('import.meta.env.CUBY_PUBLIC', '"0"')
      .replace(/(from ['"]\.[^'"]+\.json['"])(?! with)/g, "$1 with { type: 'json' }")
    return { format: 'module', source: stripTypeScriptTypes(source, { mode: 'transform' }), shortCircuit: true }
  },
})

export const studio = async (path) => import(src + path)
