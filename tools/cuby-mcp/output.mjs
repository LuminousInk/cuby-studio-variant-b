import { execFile } from 'node:child_process'
import { chmod, mkdtemp, rm, unlink, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { promisify } from 'node:util'
import { ROOT, studio } from './studio.mjs'
import { displayPath, localFile, outputPath } from './storage.mjs'
import { getHome } from './design.mjs'

const run = promisify(execFile)

export async function renderPreview({ id, view = 'hero', quality = 'low' }) {
  const { home } = await getHome(id)
  if (!home.levels.some((L) => L.walls.length || L.rooms.length)) throw new Error('Give the home some walls or rooms before rendering a preview.')
  const index = await localFile(join(ROOT, 'live', 'dist', 'index.html'))
  if (!index) throw new Error('Build the local studio first with npm run build from live/.')
  const script = await localFile(join(ROOT, 'tools', 'view.cjs'))
  if (!script) throw new Error('The local preview renderer is unavailable.')
  const shot = await outputPath(id, 'png')
  const temp = await mkdtemp(join(dirname(shot), '.preview-'))
  const input = join(temp, 'home.json')
  const withView = home.views.some((v) => v.id === view) ? view : home.views[0].id
  // Saved view IDs are data. Only an identifier can become the viewer's --view value.
  const safeView = /^[a-z0-9][a-z0-9-]*$/i.test(withView) ? withView : '_'
  try {
    await writeFile(input, JSON.stringify(home), { flag: 'wx', mode: 0o600 })
    await run(process.execPath, [script, '--offline', '--home-spec', input, '--dist', dirname(index), '--view', safeView,
      '--noframe', '--qs', 'ui=0', '--q', quality, '--size', '1050x720', '--ready-only', '--settle', '350', '--shot', shot], {
      cwd: ROOT, timeout: 120000, maxBuffer: 1024 * 1024,
      env: {
        PATH: process.env.PATH, NODE_PATH: process.env.NODE_PATH, HOME: process.env.HOME,
        PLAYWRIGHT_BROWSERS_PATH: process.env.PLAYWRIGHT_BROWSERS_PATH, TMPDIR: temp,
      },
    })
    if (!await localFile(shot)) throw new Error('The renderer did not produce a PNG.')
    await chmod(shot, 0o600)
  } catch (error) {
    await unlink(shot).catch(() => {})
    const details = [error.stderr, error.message].find(Boolean) ?? ''
    const missing = /Executable doesn't exist|Cannot find module 'playwright'/i.test(details)
    throw new Error(missing ? 'Install the project’s Playwright tooling and Chromium to render previews.' :
      error.killed ? 'The offline preview timed out while drawing the scene.' :
        'The local viewer did not finish rendering. Check the build and Chromium, then retry.')
  } finally {
    await rm(temp, { recursive: true, force: true })
  }
  return { path: displayPath(shot), view: safeView, why: 'Rendered the saved geometry and finishes in the offline studio viewer.' }
}

async function exporter(name) {
  if (!await localFile(join(ROOT, 'live', 'src', 'export', name + '.ts'))) return null
  return studio(`export/${name}.ts`)
}

async function saveOutput(id, extension, contents) {
  const path = await outputPath(id, extension)
  await writeFile(path, contents, { flag: 'wx', mode: 0o600 })
  return displayPath(path)
}

export async function exportDrawings({ id, format = 'pdf' }) {
  const { home } = await getHome(id)
  const geometry = await exporter('geometry')
  const writer = await exporter(format === 'dxf' ? 'dxf' : 'drawings')
  if (!geometry || !writer) return { available: false, why: 'Drawing writers become available when borg-export-1 is merged.' }
  if (!home.levels.some((L) => L.walls.length)) throw new Error('Add at least one wall before exporting drawings.')
  const model = geometry.makeExportModel(home)
  if (format === 'dxf') {
    return { available: true, paths: [await saveOutput(id, 'dxf', writer.writeDxf(model))], why: 'Exported the measured plan as a CAD file.' }
  }
  const sheets = writer.drawingSet(model)
  const paths = format === 'svg'
    ? await Promise.all(sheets.map((sheet) => saveOutput(id, 'svg', writer.writeSvg(sheet))))
    : [await saveOutput(id, 'pdf', new Uint8Array(await writer.writePdf(sheets, home.name, model.date)))]
  return { available: true, paths, why: 'Exported plan, elevation and schedule sheets using the measured geometry.' }
}

export async function exportIfc({ id }) {
  const { home } = await getHome(id)
  const geometry = await exporter('geometry'), writer = await exporter('ifc')
  if (!geometry || !writer) return { available: false, why: 'The IFC writer becomes available when borg-export-1 is merged.' }
  if (!home.levels.some((L) => L.walls.length)) throw new Error('Add at least one wall before exporting IFC.')
  const text = writer.writeIfc(geometry.makeExportModel(home))
  return { available: true, path: await saveOutput(id, 'ifc', text), why: 'Exported the measured storeys, spaces, walls and openings as an IFC4 model.' }
}
