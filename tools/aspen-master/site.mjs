import * as THREE from 'three'
import { pbr } from '../../live/src/engine/materials'
import { makeCoast } from '../../live/src/landscape/coastalSite'
import { pathSides } from '../../live/src/landscape/groundMaterial'
import { OceanMaterial } from '../../live/src/landscape/ocean'
import {
  decodePalisadesDem, makePalisadesBackdrop, samplePalisadesPlane,
} from '../../live/src/landscape/palisadesDem'
import { drapePolygon, makeGround } from '../../live/src/landscape/terrain'

const seaLevel = -10
const { lerp, smoothstep } = THREE.MathUtils

export async function loadDem() {
  const load = async (extension) => {
    const response = await fetch(`/assets/terrain/palisades-dem.${extension}`)
    if (!response.ok) throw new Error(`Public Palisades DEM (${extension}) returned ${response.status}`)
    return response
  }
  const [metadata, data] = await Promise.all([
    load('json').then((response) => response.json()),
    load('bin').then((response) => response.arrayBuffer()),
  ])
  return { dem: decodePalisadesDem(data), metadata }
}

function shoreline(x) {
  // The lot sits on a headland with water beyond its east and west shoulders.
  // This puts water in the peripheral view even when the +Z camera looks inland.
  const shoulder = 146 * smoothstep(Math.abs(x), 17, 45)
  const mainland = 95 * smoothstep(Math.abs(x), 110, 390)
  return 52 - shoulder + mainland + 2.8 * Math.sin(x * 0.089) + 1.4 * Math.sin(x * 0.21)
}

function buildGround(spec, dem, metadata) {
  const lot = makeGround({ ...spec.site, ocean: false, mounds: [] })
  const coast = { ...makeCoast(spec.site), shore: shoreline }
  const rasterHeight = (x, z) => samplePalisadesPlane(dem.heights, x + 315, z - 280,
    65535, metadata.samples[0], metadata.extentMeters[0]) * metadata.verticalScaleMeters
  const datum = rasterHeight(0, 0)
  const near = (x, z) => {
    const shoreDistance = shoreline(x) - z
    const yard = smoothstep(-z, 14.6, 24.3)
    const front = lerp(lot(x, -14.6), 0.83, yard)
    const graded = lerp(lot(x, z), front, (1 - smoothstep(Math.abs(x), 24, 42)) *
      smoothstep(-z, 14.6, 17) * (1 - smoothstep(-z, 29, 47)))
    const relief = THREE.MathUtils.clamp((rasterHeight(x, z) - datum) * 0.42, -8, 18)
    const lotBlend = smoothstep(Math.max(Math.abs(x) - 25, -z - 29, z - 18), 1, 31)
    const inlandHeight = graded + lotBlend * relief
    const beach = seaLevel + THREE.MathUtils.clamp(shoreDistance * 0.20, -6, 1.0)
    return lerp(beach, inlandHeight, smoothstep(shoreDistance, 3.5, 18))
  }
  const backdrop = makePalisadesBackdrop(dem, coast, seaLevel, near, 'aspen-master', 'gravel')
  const ground = (x, z) => {
    const height = backdrop.ground(x, z)
    const distance = Math.hypot(x, z)
    // Retain the ridge silhouettes while keeping the inset bluff at the scale
    // of the 38 m orbit. Preserve the shoreline and all near building grades.
    return height - Math.max(0, height - seaLevel) * 0.60 * smoothstep(distance, 175, 510)
  }
  return { ground, backdrop, rasterHeight, datum }
}

function sampleAxis(innerMin, innerMax, terraceEdges) {
  const axis = new Set(terraceEdges.flatMap((edge) => [edge - 0.045, edge + 0.045]))
  for (let x = innerMin; x <= innerMax; x += 0.4) axis.add(x)
  for (const direction of [-1, 1]) {
    const edge = direction < 0 ? innerMin : innerMax
    for (let x = 0; x < 3400; x += Math.max(0.76, 0.045 * x)) axis.add(edge + x * direction)
    axis.add(direction * 3450)
  }
  return [...axis].sort((a, b) => a - b)
}

function groundMesh(spec, { ground, backdrop, rasterHeight, datum }) {
  const grades = spec.site.slope.grading.flatMap(({ poly }) => poly)
  const xs = sampleAxis(-28, 28, [...new Set(grades.map(([x]) => x))])
  const zs = sampleAxis(-26, 19, [...new Set(grades.map(([, z]) => z))])
  const vertices = new Float32Array(xs.length * zs.length * 3)
  const colors = new Float32Array(vertices.length)
  const uv = new Float32Array(xs.length * zs.length * 2)
  const indices = []
  const tan = new THREE.Color('#c9b697')
  const sage = new THREE.Color('#a1a083')
  const sandstone = new THREE.Color('#c4a787')
  const sand = new THREE.Color('#dbcaaf')
  const tint = new THREE.Color()
  const distant = new THREE.Color()
  let i = 0
  for (const z of zs) {
    for (const x of xs) {
      const y = ground(x, z)
      vertices.set([x, y, z], i * 3)
      uv.set([x, -z], i * 2)
      const distance = Math.hypot(x, z)
      const shoreDistance = shoreline(x) - z
      const variation = Math.sin(x * 0.23 + Math.sin(z * 0.26)) * Math.cos(z * 0.19 - x * 0.13)
      const demTexture = THREE.MathUtils.clamp((rasterHeight(x, z) - datum) * 0.012, -0.15, 0.18)
      const grass = 0.22 + (0.15 * variation + demTexture) * smoothstep(distance, 11, 40)
      tint.copy(tan).lerp(sage, grass).multiplyScalar(0.98 + 0.08 * variation)
      tint.lerp(sandstone, 0.8 * (1 - smoothstep(shoreDistance, 7, 15)))
      tint.lerp(sand, (1 - smoothstep(shoreDistance, 2, 7)) * 0.92)
      if (distance > 130) {
        backdrop.colour(x, z, distant)
        distant.multiply(backdrop.textureColour).lerp(tan, 0.31)
        tint.lerp(distant, smoothstep(distance, 130, 340))
      }
      tint.toArray(colors, i * 3)
      if (i % xs.length > 0 && i >= xs.length) {
        const a = i - xs.length - 1
        const b = a + 1
        const c = i - 1
        if (Math.max(y, vertices[a * 3 + 1], vertices[b * 3 + 1], vertices[c * 3 + 1]) >= seaLevel - 1) {
          indices.push(a, c, b, b, c, i)
        }
      }
      i++
    }
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.BufferAttribute(vertices, 3))
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3))
  geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  const material = pbr('sandy_gravel', { tile: 3.4, normalScale: 0.55, roughness: 0.98, aoIntensity: 0.24 })
  material.vertexColors = true
  const mesh = new THREE.Mesh(geometry, material)
  mesh.receiveShadow = true
  mesh.name = 'graded public DEM terrain'
  return mesh
}

function paving(spec, terrain, ground, materials) {
  const drive = { id: 'drive', pts: [[11.6, -14.78], [10.6, -18.7], [8.7, -22.35]], width: 4.8, kind: 'concrete' }
  const paths = spec.site.paths.map((path) => path.id === 'drive' ? drive : path)
  // The site driveway feeds the wider apron specified for the four garage bays.
  const paved = [
    { id: 'street', pts: [[-41, -126], [-32, -78], [-26, -35], [-20, -25], [20, -25], [26, -35], [32, -78], [41, -126]], width: 6, kind: 'street' },
    ...paths,
  ]
  const asphalt = pbr('concrete', { tile: 3.2, color: '#666361', roughness: 0.96, normalScale: 0.30 })
  for (const path of paved) {
    const [left, right] = pathSides(path.pts, path.width / 2)
    const isStreet = path.kind === 'street'
    const material = isStreet ? asphalt : path.kind === 'concrete' ? materials.m.concrete : materials.m.pavers
    const lift = isStreet ? 0.045 : path.id === 'drive' ? 0.055 : 0.035
    const mesh = drapePolygon([...left, ...right.reverse()], ground, material, lift, isStreet ? 1.6 : 0.68)
    mesh.name = path.id
    terrain.add(mesh)
  }
  return paved
}

export function buildSite(spec, materials, { dem, metadata }) {
  const land = buildGround(spec, dem, metadata)
  const terrain = new THREE.Group()
  terrain.name = 'Aspen coastal headland'
  terrain.add(groundMesh(spec, land))
  const paths = paving(spec, terrain, land.ground, materials)

  const ocean = new OceanMaterial()
  const oceanGeometry = new THREE.PlaneGeometry(18000, 11000).rotateX(-Math.PI / 2).translate(0, seaLevel, 3100)
  const oceanMesh = new THREE.Mesh(oceanGeometry, ocean)
  oceanMesh.name = 'Pacific Ocean'
  return { terrain, ocean, oceanMesh, ground: land.ground, paths }
}
