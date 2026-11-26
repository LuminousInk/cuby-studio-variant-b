// Rebuild a photoscanned tree's canopy as sprays of vertex-coloured leaf blades. Poly Haven's island/jacaranda trees carry
// ~1M tiny leaf cards that cannot be thinned without leaving flecks; instead we voxelise where the original leaves are,
// keep the bark + branches from the reduced model, and grow a few blades per occupied outer voxel (double-sided, no texture).
//   node canopy.mjs <polyhaven_id> <reduced.glb> <out.glb> <bladeLen> <bladeWid> <bladesPerCell> <cell> <hexLo> <hexHi> [seed]
import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer'
import { dequantize } from '@gltf-transform/functions'
import { join, dirname } from 'node:path'
import { readFile } from 'node:fs/promises'
const [id, redPath, outPath, lenS, widS, perS, cellS, hexLo, hexHi, seedS, texPath] = process.argv.slice(2)
const HERE = dirname(new URL(import.meta.url).pathname)
await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready])
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder })
let seed = +(seedS || 1) * 9301 + 49297
const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff }
const lin = (h) => { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4 }) }
const cLo = lin(hexLo), cHi = lin(hexHi)

// 1) where were the leaves?
const orig = await io.read(join(HERE, `.cache/models/${id}/${id}.gltf`))
let minY = Infinity, maxY = -Infinity
const leafPts = []
for (const mesh of orig.getRoot().listMeshes()) for (const p of mesh.listPrimitives()) {
  const pos = p.getAttribute('POSITION').getArray(), isLeaf = /leaves/i.test(p.getMaterial()?.getName() ?? '')
  const stride = isLeaf ? Math.max(1, Math.floor(pos.length / 3 / 300000)) : 1
  for (let i = 0; i < pos.length / 3; i += stride) { if (!isLeaf) { minY = Math.min(minY, pos[i * 3 + 1]); maxY = Math.max(maxY, pos[i * 3 + 1]) } else leafPts.push(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]) }
}
const H = maxY - minY, cell = +cellS * H
console.log('height', H.toFixed(2), 'leaf pts', leafPts.length / 3)
const vox = new Map(); const key = (x, y, z) => x + ',' + y + ',' + z
let cx = 0, cy = 0, cz = 0
for (let i = 0; i < leafPts.length; i += 3) {
  const k = [Math.floor(leafPts[i] / cell), Math.floor(leafPts[i + 1] / cell), Math.floor(leafPts[i + 2] / cell)]
  const kk = key(...k); const v = vox.get(kk) ?? { k, n: 0 }; v.n++; vox.set(kk, v)
  cx += leafPts[i]; cy += leafPts[i + 1]; cz += leafPts[i + 2]
}
const nPts = leafPts.length / 3; cx /= nPts; cy /= nPts; cz /= nPts
const cells = [...vox.values()].filter((v) => {
  if (v.n < 3) return false
  const [x, y, z] = v.k
  const open = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]].some(([a, b, c]) => !vox.has(key(x + a, y + b, z + c)))
  return open || rnd() < 0.18
})
console.log('cells', vox.size, '-> kept', cells.length)

// 2) textured twig cards (alpha-tested), a few per occupied outer voxel, aimed outward/up with a little droop
const pos = [], nrm = [], col = [], uv = [], idx = []
const len = +lenS * H, wid = +widS * H, per = +perS
const norm = (v) => { const l = Math.hypot(...v) || 1; return v.map((x) => x / l) }
const addCard = (b, d, side, L, W, n, c0, c1) => {
  const s0 = pos.length / 3
  const droop = 0.18 * L
  for (const [t, v] of [[0, 1], [1, 0]]) for (const s of [-1, 1]) {
    pos.push(b[0] + d[0] * L * t + side[0] * s * W * 0.5, b[1] + d[1] * L * t + side[1] * s * W * 0.5 - droop * t * t, b[2] + d[2] * L * t + side[2] * s * W * 0.5)
    nrm.push(...n); uv.push(s < 0 ? 0 : 1, v); col.push(...(t ? c1 : c0))
  }
  idx.push(s0, s0 + 1, s0 + 3, s0, s0 + 3, s0 + 2)
}
for (const { k } of cells) {
  const c = [(k[0] + 0.5) * cell, (k[1] + 0.5) * cell, (k[2] + 0.5) * cell]
  const out = norm([c[0] - cx, (c[1] - cy) * 0.5, c[2] - cz])
  const n = norm([out[0], out[1] + 0.5, out[2]])
  const shadeK = 0.5 + 0.5 * Math.min(1, Math.max(0, (c[1] - minY) / H + 0.1)) // lower crown darker
  for (let i = 0; i < per; i++) {
    const p = [c[0] + (rnd() - 0.5) * cell, c[1] + (rnd() - 0.5) * cell, c[2] + (rnd() - 0.5) * cell]
    const ang = rnd() * Math.PI * 2
    const d = norm([out[0] * 0.9 + Math.cos(ang) * 0.6, out[1] * 0.4 + (rnd() - 0.35) * 0.8, out[2] * 0.9 + Math.sin(ang) * 0.6])
    const up = Math.abs(d[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0]
    // card plane: random roll around d, so cards face every direction (reads as foliage from any side)
    const roll = rnd() * Math.PI
    const s1 = norm([d[1] * up[2] - d[2] * up[1], d[2] * up[0] - d[0] * up[2], d[0] * up[1] - d[1] * up[0]])
    const s2 = norm([d[1] * s1[2] - d[2] * s1[1], d[2] * s1[0] - d[0] * s1[2], d[0] * s1[1] - d[1] * s1[0]])
    const side = [s1[0] * Math.cos(roll) + s2[0] * Math.sin(roll), s1[1] * Math.cos(roll) + s2[1] * Math.sin(roll), s1[2] * Math.cos(roll) + s2[2] * Math.sin(roll)]
    const t = rnd()
    const c0 = cLo.map((v, j) => (v + (cHi[j] - v) * t * 0.5) * shadeK), c1 = cLo.map((v, j) => (v + (cHi[j] - v) * (0.4 + 0.6 * t)) * (0.75 + 0.25 * shadeK))
    addCard(p, d, side, len * (0.75 + rnd() * 0.5), wid * (0.8 + rnd() * 0.4), n, c0, c1)
  }
}
console.log('card tris', idx.length / 3)

// 3) swap into the reduced model
const doc = await io.read(redPath)
await doc.transform(dequantize())
const root = doc.getRoot(), buffer = root.listBuffers()[0]
let target = null
for (const mesh of root.listMeshes()) for (const p of mesh.listPrimitives()) if (p.getMaterial()?.getAlphaMode() !== 'OPAQUE') { target = mesh; mesh.removePrimitive(p) }
const A = (type, arr) => doc.createAccessor().setType(type).setArray(arr).setBuffer(buffer)
const tex = doc.createTexture(id + '_leaves').setImage(new Uint8Array(await readFile(texPath))).setMimeType('image/png')
const mat = doc.createMaterial(id + '_leaves').setBaseColorTexture(tex).setAlphaMode('MASK').setAlphaCutoff(0.5).setRoughnessFactor(0.9).setMetallicFactor(0).setDoubleSided(true)
const prim = doc.createPrimitive().setMaterial(mat)
  .setAttribute('POSITION', A('VEC3', new Float32Array(pos))).setAttribute('NORMAL', A('VEC3', new Float32Array(nrm))).setAttribute('COLOR_0', A('VEC3', new Float32Array(col))).setAttribute('TEXCOORD_0', A('VEC2', new Float32Array(uv)))
  .setIndices(A('SCALAR', new Uint32Array(idx)))
target.addPrimitive(prim)
await io.write(outPath, doc)
