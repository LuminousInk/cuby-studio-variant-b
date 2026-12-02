import * as THREE from 'three'
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js'
import { LA_REBUILD_STYLES, hasLaInteriors, laSpecWithInterior } from '../live/src/model/homes/laRebuildStyles'
import { HOMES } from '../live/src/model/homes/all'
import { buildHome } from '../live/src/builder/buildHome'
import { placeFurniture } from '../live/src/furniture/catalog'
import { makeGround, buildTerrain } from '../live/src/landscape/terrain'
import { MaterialLibrary } from '../live/src/engine/materials'
import { Atmosphere, hourForHome } from '../live/src/engine/sky'
import { readPhotoSky } from '../live/src/engine/photo'
import { LIGHTMAP_VERSION, LIGHTMAP_PRESETS, lightmapFingerprint, lightmapShellKey } from '../live/src/engine/lightmapFormat'

window.exportLightmaps = async (ids, options) => {
  const homes = ids.length ? ids.map((id) => HOMES.find((home) => home.id === id)) : HOMES
  if (homes.some((home) => !home)) throw new Error('Unknown home ID')
  const renderer = new THREE.WebGLRenderer()
  renderer.toneMapping = THREE.NoToneMapping
  renderer.debug.onShaderError = (gl, program, vertex, fragment) => {
    throw new Error([gl.getProgramInfoLog(program), gl.getShaderInfoLog(vertex), gl.getShaderInfoLog(fragment)].filter(Boolean).join('\n')
      || 'WebGL rejected a bake shader')
  }
  if (!renderer.extensions.has('EXT_color_buffer_float')) {
    throw new Error('Floating-point sky capture is required')
  }
  const sky = new Atmosphere(renderer, new THREE.Scene(), null, 64)
  const lib = new MaterialLibrary()
  lib.furn(true)
  await sky.ready
  try {
    for (const spec of homes) {
      if (hasLaInteriors(spec)) {
        for (const { id } of LA_REBUILD_STYLES) {
          await bakeHome(renderer, sky, lib, laSpecWithInterior(spec, id), options, id)
        }
      } else await bakeHome(renderer, sky, lib, spec, options)
    }
  } finally {
    sky.dispose()
    renderer.dispose()
  }
}

async function bakeHome(renderer, atmosphere, lib, spec, { density }, style) {
  const key = style ? `${spec.id}/${style}` : spec.id
  lib.applyFinishes(spec.finishes)
  const ground = makeGround(spec.site, spec.site.boundary ? Object.values(spec.levels[0].corners) : undefined)
  const home = buildHome(spec, lib, ground, true)
  const fixtures = await placeFurniture(spec, lib, home, ground, { lightmaps: true, bakeOnly: true, configurableKitchen: true })
  const receivers = [...home.lightmapMeshes, ...fixtures.children.filter((mesh) => mesh.userData.lightmapLevel)]
  const terrain = buildTerrain(spec.site, ground, lib, [...home.footprint, ...(spec.platforms ?? []).map((p) => p.poly)], true, home.foundationContacts)
  const charts = new Map()
  const levels = []
  for (const { id } of spec.levels) {
    const meshes = receivers.filter((mesh) => mesh.userData.lightmapLevel === id)
    if (!meshes.length) continue
    const originals = new Map(meshes.map((mesh) => [mesh.name, mesh]))
    if (originals.size !== meshes.length) throw new Error(`Duplicate mesh IDs on ${id}`)
    const atlas = await window.unwrapLightmap(meshes.map(({ name, geometry }) => ({
      // Allocate more samples across the narrow trim faces without scaling the Cycles scene.
      id: name, positions: Array.from(geometry.attributes.position.array,
        (coordinate) => style && name.endsWith('/walls:baseboard') ? coordinate * 1.65 : coordinate),
      normals: Array.from(geometry.attributes.normal.array), indices: Array.from(geometry.index.array),
    })), density ?? 22, style ? 3 : 5)
    console.log(`${key}/${id}: ${atlas.width}×${atlas.height}, ${meshes.length} receivers`)
    for (const row of atlas.meshes) charts.set(originals.get(row.id), row)
    levels.push({ id, width: atlas.width, height: atlas.height, meshes: atlas.meshes.map(({ id, remap, index }) => ({
      id, fingerprint: lightmapFingerprint(originals.get(id).geometry), vertices: remap.length, indices: index.length,
    })) })
  }
  const rows = [...charts.values()]
  const bakedIrradianceScale = spec.interiorLighting?.bakedIrradianceScale
  const manifest = {
    version: LIGHTMAP_VERSION, shell: lightmapShellKey(spec), levels,
    ...(!style && bakedIrradianceScale !== undefined && { irradianceScale: bakedIrradianceScale }),
    // The live sun adds the direct term. Calibrate the baked return independently.
    ...(style && { style, environmentBlend: 0.88, irradianceScale: style === 'california-modern' ? 0.75 : 1.0 }),
    geometryBytes: rows.reduce((sum, row) => sum + row.remap.length * 8 + row.index.length * 4, 0),
  }

  const scene = new THREE.Scene()
  const proxies = new Map()
  for (const root of [home.root, fixtures, terrain.mesh]) {
    root.updateMatrixWorld(true)
    root.traverse((source) => {
      if (!source.isMesh) return
      const original = source.material
      // Open glass apertures admit skylight. Frames, reveals and roofs still cast shadows.
      if (original === lib.m.glass || original === lib.m.glow || original.transparent) return
      let proxy = proxies.get(original)
      if (!proxy) {
        const color = original.color?.clone() ?? new THREE.Color(0.5, 0.5, 0.5)
        if (style && source.userData.matKey === 'baseboard') color.copy(lib.m.wallInt.color).multiplyScalar(0.92)
        // A texture typically modulates the finish, but opaque room finishes still
        // return substantial diffuse light even when their maps aren't exported.
        if (original.map) color.multiplyScalar(0.8)
        if (source === terrain.mesh) color.setRGB(0.15, 0.18, 0.11)
        color.setRGB(...color.toArray().map((channel) => THREE.MathUtils.clamp(channel, 0.025, 0.9)))
        proxy = new THREE.MeshStandardMaterial({ color, roughness: 1, side: THREE.DoubleSide })
        proxies.set(original, proxy)
      }
      const chart = charts.get(source)
      const geometry = bakeGeometry(source, chart)
      const mesh = new THREE.Mesh(geometry, proxy)
      mesh.name = chart ? `LM_${source.userData.lightmapLevel}` : 'Occluder'
      if (chart) mesh.userData.lightmapReceiver = source.name
      scene.add(mesh)
    })
  }
  try {
    const buffer = await new GLTFExporter().parseAsync(scene, { binary: true, onlyVisible: false })
    await window.writeBakeInput(key, 'scene.glb', base64(buffer))
    atmosphere.setSite(spec.site.sunAzimuth, spec.site.sunElevation)
    const presets = {}
    for (const preset of LIGHTMAP_PRESETS) {
      const hour = hourForHome(spec, preset)
      const elevation = atmosphere.setHour(hour)
      const daylight = THREE.MathUtils.smoothstep(elevation, -4, 10)
      const intensity = 2.1 * THREE.MathUtils.lerp(0.075, 1, daylight)
      atmosphere.captureEnvironment(intensity)
      const sky = readPhotoSky(renderer, atmosphere.reflection)
      const { data, width, height } = sky.image
      const rgb = new Float32Array(width * height * 3)
      for (let i = 0; i < width * height; i++) {
        for (let c = 0; c < 3; c++) rgb[i * 3 + c] = THREE.DataUtils.fromHalfFloat(data[i * 4 + c]) * intensity
      }
      await window.writeBakeInput(key, `${preset}.sky.f32`, base64(rgb.buffer))
      presets[preset] = {
        hour, elevation, sky: { width, height }, sun: {
          dir: atmosphere.sunDirection.toArray(), rgb: atmosphere.sunIrradiance.toArray(),
        },
      }
      sky.dispose()
    }
    await window.writeBakeLayout(key, manifest, rows, presets)
  } finally {
    scene.traverse((mesh) => mesh.geometry?.dispose())
    home.dispose()
    terrain.dispose()
    fixtures.traverse((mesh) => mesh.geometry?.dispose())
    for (const proxy of proxies.values()) proxy.dispose()
  }
}

function bakeGeometry(source, chart) {
  const input = source.geometry
  const geometry = new THREE.BufferGeometry()
  for (const name of ['position', 'normal']) {
    const attribute = input.getAttribute(name)
    if (!attribute) continue
    const count = chart ? chart.remap.length : attribute.count
    const array = new Float32Array(count * 3)
    for (let i = 0; i < count; i++) {
      const index = chart ? chart.remap[i] : i
      for (let c = 0; c < 3; c++) array[i * 3 + c] = attribute.getComponent(index, c)
    }
    geometry.setAttribute(name, new THREE.BufferAttribute(array, 3))
  }
  if (chart) {
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(chart.uv, 2))
    geometry.setIndex(chart.index)
  } else if (input.index) geometry.setIndex(input.index.clone())
  geometry.applyMatrix4(source.matrixWorld)
  return geometry
}

function base64(buffer) {
  const bytes = new Uint8Array(buffer)
  let binary = ''
  for (let i = 0; i < bytes.length; i += 16384) binary += String.fromCharCode(...bytes.subarray(i, i + 16384))
  return btoa(binary)
}
