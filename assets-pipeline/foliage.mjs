// Foliage reducer: turns Poly Haven's multi-million-triangle trees into real-time trees by keeping a
// random subset of the twig/leaf cards and scaling each kept card up around its own centre, so the
// silhouette and the natural branch distribution survive. Trunks/branches are simplified.
//   node --max-old-space-size=6000 foliage.mjs <polyhaven_id> <out_key> <keep> <scale> <trunkRatio> [texSize]
import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { simplify, weld, prune, dedup, textureCompress, flatten, compactPrimitive, meshopt } from '@gltf-transform/functions'
import { MeshoptSimplifier, MeshoptEncoder } from 'meshoptimizer'
import sharp from 'sharp'
import { join, dirname } from 'node:path'
import { readFile } from 'node:fs/promises'

const [id, outKey, keepS, scaleS, trunkS, texS] = process.argv.slice(2)
const keep = +keepS, scale = +scaleS, trunkRatio = +trunkS, texSize = +(texS || 1024)
const HERE = dirname(new URL(import.meta.url).pathname)
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS)
const doc = await io.read(join(HERE, '.cache/models', id, `${id}.gltf`))

function hash(i) { let x = (i * 2654435761) >>> 0; x ^= x >>> 16; x = Math.imul(x, 2246822507) >>> 0; x ^= x >>> 13; return (x >>> 0) / 4294967296 }

function isFoliage(prim) {
  const m = prim.getMaterial(); const n = (m?.getName() || '').toLowerCase()
  return m && (m.getAlphaMode() !== 'OPAQUE' || /twig|leaves|leaf|needle/.test(n))
}

let before = 0, after = 0
for (const mesh of doc.getRoot().listMeshes()) {
  for (const prim of mesh.listPrimitives()) {
    const idxAcc = prim.getIndices(); const posAcc = prim.getAttribute('POSITION')
    before += idxAcc.getCount() / 3
    if (!isFoliage(prim)) continue
    const idx = idxAcc.getArray(); const n = posAcc.getCount(); const pos = posAcc.getArray()
    // connected components (cards)
    const par = new Int32Array(n); for (let i = 0; i < n; i++) par[i] = i
    const f = (x) => { while (par[x] !== x) { par[x] = par[par[x]]; x = par[x] } return x }
    for (let t = 0; t < idx.length; t += 3) { const a = f(idx[t]); par[f(idx[t + 1])] = a; par[f(idx[t + 2])] = a }
    const root = new Int32Array(n); for (let i = 0; i < n; i++) root[i] = f(i)
    // component stats
    const triCount = new Map(), cx = new Map(), cy = new Map(), cz = new Map(), vc = new Map()
    for (let t = 0; t < idx.length; t += 3) { const r = root[idx[t]]; triCount.set(r, (triCount.get(r) || 0) + 1) }
    for (let i = 0; i < n; i++) { const r = root[i]; cx.set(r, (cx.get(r) || 0) + pos[i * 3]); cy.set(r, (cy.get(r) || 0) + pos[i * 3 + 1]); cz.set(r, (cz.get(r) || 0) + pos[i * 3 + 2]); vc.set(r, (vc.get(r) || 0) + 1) }
    // decide which components survive: favour cards on the outer shell of the crown (the visible part)
    const bins = new Map()
    const comps = []
    for (const [r, tc] of triCount) {
      const c = vc.get(r)
      const x = cx.get(r) / c, y = cy.get(r) / c, z = cz.get(r) / c
      const rad = Math.hypot(x, z), bin = Math.floor(y / 0.5)
      bins.set(bin, Math.max(bins.get(bin) || 0, rad))
      comps.push([r, tc, rad, bin])
    }
    const keepComp = new Map()
    let sumP = 0
    const probs = comps.map(([r, tc, rad, bin]) => {
      const R = Math.max(0.2, bins.get(bin) || 1)
      const k = Math.min(1, rad / R)
      const w = 0.25 + 1.75 * k * k * k
      sumP += w
      return w
    })
    const norm = comps.length / sumP
    comps.forEach(([r, tc], i) => {
      const small = tc <= 8
      const p = Math.min(1, (small ? keep : keep * 1.6) * probs[i] * norm)
      keepComp.set(r, hash(r) < p)
    })
    // scale kept vertices about their component centre
    const s = scale, sBig = Math.sqrt(scale)
    for (let i = 0; i < n; i++) {
      const r = root[i]
      if (!keepComp.get(r)) continue
      const c = vc.get(r); const k = triCount.get(r) <= 8 ? s : sBig
      const mx = cx.get(r) / c, my = cy.get(r) / c, mz = cz.get(r) / c
      pos[i * 3] = mx + (pos[i * 3] - mx) * k
      pos[i * 3 + 1] = my + (pos[i * 3 + 1] - my) * k
      pos[i * 3 + 2] = mz + (pos[i * 3 + 2] - mz) * k
    }
    posAcc.setArray(pos)
    const out = []
    for (let t = 0; t < idx.length; t += 3) if (keepComp.get(root[idx[t]])) out.push(idx[t], idx[t + 1], idx[t + 2])
    idxAcc.setArray(n > 65535 ? new Uint32Array(out) : new Uint16Array(out))
    const mat = prim.getMaterial()
    mat.setAlphaMode('MASK'); mat.setAlphaCutoff(0.45); mat.setDoubleSided(true)
  }
}

await MeshoptSimplifier.ready
// simplify only opaque wood parts: temporarily detach foliage? simplify() works per primitive; we pass a
// conservative ratio and rely on lockBorder=false. Foliage prims have already been decimated so we
// protect them by running simplify only when trunkRatio < 1 and filtering inside a custom transform.
const trunkPrims = []
for (const mesh of doc.getRoot().listMeshes()) for (const prim of mesh.listPrimitives()) if (!isFoliage(prim)) trunkPrims.push(prim)
// mark foliage prims so simplify skips them: gltf-transform's simplify has no filter, so we move foliage
// into a holding mesh during simplification.
const holding = []
for (const mesh of doc.getRoot().listMeshes()) for (const prim of mesh.listPrimitives()) if (isFoliage(prim)) { holding.push([mesh, prim]); mesh.removePrimitive(prim) }
await doc.transform(weld({}), simplify({ simplifier: MeshoptSimplifier, ratio: trunkRatio, error: 0.004 }))
for (const [mesh, prim] of holding) mesh.addPrimitive(prim)

// reset variant nodes to the origin and name their mesh nodes variant_a, variant_b, ...
let vi = 0
const scene = doc.getRoot().listScenes()[0]
for (const top of scene.listChildren()) {
  const t = top.getTranslation(); top.setTranslation([0, t[1], 0])
  const name = 'variant_' + 'abcdefgh'[vi++]
  top.traverse((nd) => { if (nd.getMesh()) { nd.setName(name); nd.getMesh().setName(name) } })
}
for (const mesh of doc.getRoot().listMeshes()) for (const prim of mesh.listPrimitives()) compactPrimitive(prim)
await MeshoptEncoder.ready
io.registerDependencies({ 'meshopt.encoder': MeshoptEncoder })
await doc.transform(flatten(), prune(), dedup(), meshopt({ encoder: MeshoptEncoder, level: 'medium' }), textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [texSize, texSize], quality: 86 }))
for (const mesh of doc.getRoot().listMeshes()) for (const prim of mesh.listPrimitives()) after += prim.getIndices().getCount() / 3
const out = join(process.env.OUT_DIR ?? join(HERE, '../live/public/assets/models'), `${outKey}.glb`)
await io.write(out, doc)
const kb = Math.round((await readFile(out)).length / 1024)
console.log(outKey, id, `tris ${before} -> ${after}`, `${kb} KB`, 'variants', vi)
