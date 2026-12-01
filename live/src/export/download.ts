import { strToU8, zipSync } from 'fflate'
import { furnitureBounds } from '../editor/furnitureBounds'
import type { Engine } from '../engine/Engine'
import { interiorPalette } from '../engine/materials'
import { hasLaInteriors, laStyleWallPaint } from '../model/homes/laRebuildStyles'
import { emptyWallPaint } from '../model/wallFinish'
import type { HomeSpec } from '../model/spec'
import { saveFile } from '../ui/save'
import { drawingSet, writePdf, writeSvg } from './drawings'
import { writeDxf } from './dxf'
import { makeExportModel, words } from './geometry'
import type { ExportOptions } from './geometry'
import { writeIfc } from './ifc'

export type ExportFormat = 'pdf' | 'dxf' | 'svg' | 'ifc'
const fileBase = (name: string) => name.normalize('NFKD').replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '').toLowerCase().slice(0, 96) || 'cuby-home'

export async function downloadHome(format: ExportFormat, home: HomeSpec, options: ExportOptions, engine?: Engine | null) {
  const palette = interiorPalette(home.finishes.interior)
  const paint = hasLaInteriors(home) && engine?.home
    ? laStyleWallPaint(home, home.finishes.interior, engine.home.wallFaces.values(), options.paint ?? emptyWallPaint())
    : options.paint
  const model = makeExportModel(home, {
    ...options,
    paint,
    floorFinishes: options.floorFinishes ?? { wood: words(palette.floor), tile: words(palette.tile) },
    ground: engine ? (x, z) => engine.ground(x, z) : options.ground,
    measure: options.measure ?? (engine ? furnitureBounds(engine.lib.furn()) : undefined),
  })
  const name = fileBase(home.name)
  switch (format) {
    case 'dxf':
      return saveFile(name + '-cad.dxf', new Blob([writeDxf(model)], { type: 'application/dxf' }))
    case 'ifc':
      return saveFile(name + '-bim.ifc', new Blob([writeIfc(model)], { type: 'application/x-step' }))
    case 'pdf':
      return saveFile(name + '-drawings.pdf', new Blob([await writePdf(drawingSet(model), home.name, model.date)], { type: 'application/pdf' }))
    case 'svg': {
      const items = drawingSet(model).map((sheet) => [name + '-' + sheet.id + '.svg', strToU8(writeSvg(sheet))])
      const archive = zipSync(Object.fromEntries(items))
      return saveFile(name + '-svg-sheets.zip', new Blob([archive as BlobPart], { type: 'application/zip' }))
    }
  }
}
