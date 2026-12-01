import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

const [, , outputs, scratch] = process.argv
// Keep IFC-lite's native diagnostics separate from the machine-readable report.
console.log = (...args) => console.error(...args)
console.info = (...args) => console.error(...args)
const fromScratch = createRequire(join(resolve(scratch), 'package.json'))
const { default: init, IfcAPI } = await import(pathToFileURL(fromScratch.resolve('@ifc-lite/wasm')).href)
await init({ module_or_path: readFileSync(fromScratch.resolve('@ifc-lite/wasm/ifc-lite_bg.wasm')) })

const geometryTypes = new Set(['IFCWALL', 'IFCSLAB', 'IFCROOF', 'IFCDOOR', 'IFCWINDOW', 'IFCSPACE', 'IFCSTAIR', 'IFCFURNISHINGELEMENT'])
const round = (n) => Math.round(n * 10000) / 10000
const report = {}
for (const entry of readdirSync(outputs, { withFileTypes: true })) {
  if (!entry.isDirectory()) continue
  const path = join(outputs, entry.name)
  const { counts: expected, geometry } = JSON.parse(readFileSync(join(path, 'expected.json'), 'utf8'))
  const data = readFileSync(join(path, 'model.ifc'))
  const api = new IfcAPI()
  const scan = api.scanEntityIndexShard(data, 0, data.length)
  const types = new Map(), counts = {}
  const expectedMeshes = new Set()
  for (const [index, id] of scan.ids.entries()) {
    const start = scan.starts[index], row = data.toString('utf8', start, start + scan.lengths[index])
    const kind = row.match(/=\s*(IFC[A-Z0-9]+)\(/)?.[1]
    assert.ok(kind, row)
    types.set(id, kind)
    counts[kind] = (counts[kind] ?? 0) + 1
    if (geometryTypes.has(kind) && !/IFCSLAB\([^,]+,\$,.*,#\d+,\$,\$,\.FLOOR\.\)/.test(row)) expectedMeshes.add(id)
  }
  assert.deepEqual(counts, expected, entry.name + ' STEP entity counts')
  const pre = api.buildPrePassOnce(data)
  assert.equal(pre.unitScale, 1)
  assert.equal(pre.needsShift, false)
  const mesh = api.processGeometryBatch(data, pre.jobs, pre.unitScale, ...pre.rtcOffset, pre.needsShift,
    pre.voidKeys, pre.voidCounts, pre.voidValues, pre.styleIds, pre.styleColors, pre.planeAngleToRadians,
    pre.materialElementIds, pre.materialColorCounts, pre.materialColors)
  for (const diagnostic of ['totalCsgFailures', 'totalUnsupportedItems', 'silentNoOps']) {
    assert.equal(mesh.diagnostics?.[diagnostic] ?? 0, 0, entry.name + ' ' + diagnostic)
  }
  const triangles = mesh.totalTriangles
  assert.ok(triangles > 0, entry.name + ' empty IFC mesh')
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity]
  const wallMin = [...min], wallMax = [...max]
  const meshCounts = {}
  for (let i = 0; i < mesh.length; i++) {
    const part = mesh.takeMesh(i)
    const positions = part.positions, origin = part.origin, kind = types.get(part.expressId)
    assert.ok((geometryTypes.has(kind) || kind === 'IFCOPENINGELEMENT') && positions.length > 0, part.ifcType)
    expectedMeshes.delete(part.expressId)
    meshCounts[kind] = (meshCounts[kind] ?? 0) + 1
    for (let j = 0; j < positions.length; j++) {
      const axis = j % 3, value = origin[axis] + positions[j]
      assert.ok(Number.isFinite(value))
      min[axis] = Math.min(min[axis], value)
      max[axis] = Math.max(max[axis], value)
      if (kind === 'IFCWALL') {
        wallMin[axis] = Math.min(wallMin[axis], value)
        wallMax[axis] = Math.max(wallMax[axis], value)
      }
    }
    part.free()
  }
  // The viewer does not render IfcSpace by default. Its entity count still comes from the STEP scan.
  assert.deepEqual([...expectedMeshes].filter((id) => types.get(id) !== 'IFCSPACE'), [], entry.name + ' missing geometry')
  const levelsWithWalls = geometry.filter((l) => l.wallCount > 0)
  for (const [planAxis, meshAxis] of [[0, 0], [1, 2]]) {
    const low = Math.min(...levelsWithWalls.map(({ wallExtents }) => wallExtents.min[planAxis]))
    const high = Math.max(...levelsWithWalls.map(({ wallExtents }) => wallExtents.max[planAxis]))
    assert.ok(Math.abs(wallMin[meshAxis] - low) < 0.03 && Math.abs(wallMax[meshAxis] - high) < 0.03,
      entry.name + ' world wall bounds ' + JSON.stringify({ low, high, wallMin, wallMax }))
  }
  const elevation = Math.min(...levelsWithWalls.map((l) => l.elevation))
  assert.ok(Math.abs(wallMin[1] - elevation) < 0.03, entry.name + ' lowest wall elevation')
  if (entry.name === 'drawn-courtyard') assert.equal(round(wallMax[0] - wallMin[0]), 8.64)
  report[entry.name] = { counts, meshCounts, meshes: mesh.length, triangles,
    boundsMetres: [min.map(round), max.map(round)], wallBoundsMetres: [wallMin.map(round), wallMax.map(round)],
    openingHosts: mesh.diagnostics?.hostsWithOpenings ?? 0, csgFailures: 0 }
  mesh.free()
  api.free()
}
assert.ok(Object.keys(report).length > 0)
process.stdout.write(JSON.stringify(report, null, 2) + '\n')
