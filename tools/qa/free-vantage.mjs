// CPU audit of the full pose population. Screenshots use the app's renderer.
import { fileURLToPath } from 'node:url'
import * as THREE from '../../live/node_modules/three/build/three.module.js'
import { MeshBVH, SAH, StaticGeometryGenerator } from '../../live/node_modules/three-mesh-bvh/src/index.js'
import { createServer } from '../../live/node_modules/vite/dist/node/index.js'

export const freeViewports = [[412, 915], [1440, 900]]
export const ownerReference = { home: 'woodland-modern', style: 'design-california-modern',
  id: 'owner-reference', pos: [1.75, 2.5, 2.8], target: [-0.85, -0.35, -4.9] }
export const ownerFov = (width, height) => width < height ? 92 : 58
const mainRooms = new Set(['living', 'kitchen', 'dining', 'bed', 'office'])
const floorKeys = new Set(['floorWood', 'floorTile', 'floorStone', 'floorCarpet', 'concrete', 'deck', 'deckIpe', 'pavers', 'stair'])
const grid = 32
const pitchAngles = [-15, -2.5, 10]
const step = 0.75
const eyeHeight = 1.6
const footprintHeight = 0.06
const wallClearance = 0.24
const nonOccupyingTypes = new Set(['rug', 'outdoorRug', 'curtain', 'art', 'mirror', 'downlight'])
const zones = new Map([
  ['island', 'island aisle'], ['kitchenRun', 'kitchen work aisle'], ['barStool', 'island seating aisle'],
  ['bed', 'bedside or foot of bed'], ['desk', 'desk approach'], ['sofa', 'lounge aisle'],
  ['sectional', 'lounge aisle'], ['armchair', 'seating area'], ['diningSet', 'dining approach'], ['diningTable', 'dining approach'],
])

function segmentDistance(x, z, { a, b }) {
  const dx = b[0] - a[0], dz = b[1] - a[1]
  const t = THREE.MathUtils.clamp(((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1), 0, 1)
  return Math.hypot(x - a[0] - t * dx, z - a[1] - t * dz)
}

export function visibleGeometry(roots, walkables) {
  const floor = [], body = []
  const instance = new THREE.Matrix4()
  for (const root of roots) {
    root.updateMatrixWorld(true)
    root.traverseVisible(mesh => {
      if (!mesh.isMesh || mesh.userData.matKey === 'glass' || mesh.userData.contactSamples) return
      const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material]
      const solid = materials.map(mat => mat.visible && (!mat.transparent || mat.opacity >= 0.4))
      if (!solid.some(Boolean)) return
      const source = mesh.geometry
      const position = source.attributes.position
      let index = source.index
      if (!solid.every(Boolean)) {
        // Keep opaque material groups from models with glazing or transparent fabric.
        const indices = []
        for (const group of source.groups) {
          if (!solid[group.materialIndex]) continue
          for (let i = group.start; i < group.start + group.count; i++) indices.push(index ? index.getX(i) : i)
        }
        if (!indices.length) return
        index = indices
      }
      // World-space baking needs float positions. Packed scans use normalized
      // integers in model space and would truncate or wrap world coordinates.
      let vertices = position
      if (position.normalized || !(position.array instanceof Float32Array) || position.isInterleavedBufferAttribute) {
        vertices = new THREE.Float32BufferAttribute(position.count * 3, 3)
        for (let i = 0; i < position.count; i++) vertices.setXYZ(i, position.getX(i), position.getY(i), position.getZ(i))
      }
      const geometry = new THREE.BufferGeometry().setAttribute('position', vertices)
        .setIndex(index ?? Array.from({ length: position.count }, (_, i) => i))
      const target = walkables.has(mesh) && floorKeys.has(mesh.userData.matKey ?? materials[0].name) ? floor : body
      const count = mesh.isInstancedMesh ? mesh.count : 1
      for (let i = 0; i < count; i++) {
        const proxy = new THREE.Mesh(geometry, mesh.material)
        proxy.matrixAutoUpdate = false
        proxy.matrix.copy(mesh.matrixWorld)
        if (mesh.isInstancedMesh) {
          mesh.getMatrixAt(i, instance)
          proxy.matrix.multiply(instance)
        }
        proxy.updateMatrixWorld(true)
        target.push(proxy)
      }
    })
  }
  const bvh = meshes => {
    const generator = new StaticGeometryGenerator(meshes)
    generator.attributes = ['position']
    generator.useGroups = false
    const geometry = generator.generate()
    return new MeshBVH(geometry, { strategy: SAH, maxLeafSize: 16 })
  }
  return { floor: bvh(floor), body: bvh(body) }
}

function cameraAudit({ floor, body }, pointInPoly, rooms, platforms, anchors) {
  const camera = new THREE.PerspectiveCamera()
  const ray = new THREE.Ray()
  const sample = new THREE.Vector3()
  const rays = new Map()
  const radians = THREE.MathUtils.degToRad
  function floorZone({ x, y, z }) {
    const room = rooms.find(r => Math.abs(r.floorY - y) < 0.18 && pointInPoly(x, z, r.poly))
    if (!room) {
      const platform = platforms.find(p => Math.abs(p.top - y) < 0.12 && pointInPoly(x, z, p.poly))
      return platform ? platform.id.replaceAll('-', ' ') : 'Adjacent stair, landing or threshold'
    }
    if (room.id === 'great' && anchors.some(a => a.id === 'window-nook-bench') &&
        x > -0.9 && x < 3.1 && z > -0.8 && z < 3.9) return room.name + ' / island–living aisle'
    let nearest = 2
    let zone = 'open floor'
    for (const anchor of anchors) {
      if (anchor.room !== room) continue
      const distance = Math.hypot(x - anchor.x, z - anchor.z)
      if (distance >= nearest) continue
      nearest = distance
      zone = anchor.zone
    }
    return room.name + ' / ' + zone
  }
  return ({ pos, yaw, pitch, target, fov, width, height }, identify = false) => {
    ray.origin.fromArray(pos)
    let bare = 0
    const side = target ? 48 : grid
    const lower = Math.round(side * 0.55)
    const labels = new Map()
    const mask = target ? new Uint8Array(side ** 2) : null
    const lens = JSON.stringify([yaw, pitch, target && [pos, target], width, height, fov])
    let directions = rays.get(lens)
    if (!directions) {
      camera.position.copy(ray.origin)
      if (target) camera.lookAt(...target)
      else camera.rotation.set(radians(pitch), radians(yaw), 0, 'YXZ')
      camera.aspect = width / height
      camera.fov = fov
      camera.updateProjectionMatrix()
      camera.updateMatrixWorld(true)
      directions = []
      for (let y = 0; y < (target ? side : lower); y++) for (let x = 0; x < side; x++) {
        sample.set((x + 0.5) * 2 / side - 1, (y + 0.5) * 2 / side - 1, 0.5).unproject(camera)
        const direction = sample.clone().sub(ray.origin).normalize()
        if (direction.y < -1e-5) directions.push({ direction, index: y * side + x })
      }
      rays.set(lens, directions)
    }
    for (const { direction, index } of directions) {
      ray.direction.copy(direction)
      const hit = floor.raycastFirst(ray)
      if (!hit || hit.face.normal.y < 0.9 || body.raycastFirst(ray, THREE.DoubleSide, 0, hit.distance + 0.001)) continue
      if (mask) mask[index] = 1
      if (index >= lower * side) continue
      bare++
      if (identify) {
        const label = floorZone(hit.point)
        labels.set(label, (labels.get(label) ?? 0) + 1)
      }
    }
    let largest = 0
    if (mask) for (let start = 0; start < mask.length; start++) {
      if (!mask[start]) continue
      const queue = [start]
      mask[start] = 0
      for (let head = 0; head < queue.length; head++) {
        const i = queue[head]
        for (const next of [i - side, i + side, i % side ? i - 1 : -1, i % side < side - 1 ? i + 1 : -1]) {
          if (!mask[next]) continue
          queue.push(next)
          mask[next] = 0
        }
      }
      largest = Math.max(largest, queue.length)
    }
    return { lowerBare: bare / (side * lower), ...(mask && { largestBlob: largest / mask.length }),
      ...(identify && { zone: [...labels].sort((a, b) => b[1] - a[1])[0]?.[0] ?? '—' }) }
  }
}

function standingPoints(room, home, footprint, pointInPoly, obstacles) {
  const [xs, zs] = [0, 1].map(i => room.poly.map(p => p[i]))
  const blockers = obstacles.filter(({ baseY, bounds }) =>
    baseY + bounds.min.y < room.floorY + eyeHeight && baseY + bounds.max.y > room.floorY + footprintHeight)
  const walls = home.colliders.filter(({ y0, y1 }) => room.floorY + 1 >= y0 && room.floorY + 0.3 <= y1)
  const down = new THREE.Ray(new THREE.Vector3(), new THREE.Vector3(0, -1, 0))
  const local = new THREE.Vector3()
  const points = []
  for (let i = Math.floor(Math.min(...xs) / step); i * step <= Math.max(...xs); i++) {
    for (let j = Math.floor(Math.min(...zs) / step); j * step <= Math.max(...zs); j++) {
      const x = (i + 0.5) * step, z = (j + 0.5) * step
      if (!pointInPoly(x, z, room.poly) || walls.some(wall => segmentDistance(x, z, wall) < wall.r + wallClearance)) continue
      down.origin.set(x, room.floorY + 0.12, z)
      const hit = footprint.raycastFirst(down, THREE.FrontSide, 0, 0.19)
      if (!hit || hit.face.normal.y < 0.9) continue
      const y = hit.point.y + eyeHeight
      if (blockers.some(({ inverse, bounds: { min, max } }) => {
        local.set(x, y, z).applyMatrix4(inverse)
        return local.x >= min.x && local.x <= max.x && local.z >= min.z && local.z <= max.z
      })) continue
      points.push([x, y, z])
    }
  }
  return points
}

export async function collectFreeVantages({ home: onlyHome, style: onlyStyle, publicOnly = false, onProgress = () => {} } = {}) {
  const root = fileURLToPath(new URL('../../live/', import.meta.url))
  const server = await createServer({ root, optimizeDeps: { noDiscovery: true, include: [] },
    server: { middlewareMode: true, watch: null, ws: false } })
  try {
    const load = path => server.ssrLoadModule('/src/' + path + '.ts')
    const { withInteriorAssets } = await load('test/interiorAssets')
    const { interiorCases } = await load('furniture/interiorAudit')
    const { buildHome } = await load('builder/buildHome')
    const { pointInPoly } = await load('builder/geo')
    const { MaterialLibrary } = await load('engine/materials')
    const { makeGround } = await load('landscape/terrain')
    const { placeFurniture } = await load('furniture/catalog')
    const { walkViewFov } = await load('nav/walkSpawn')
    const results = [], references = []
    await withInteriorAssets(async () => {
      for (const spec of interiorCases(publicOnly)) {
        const home = spec.id, style = spec.finishes.interior
        if ((onlyHome && home !== onlyHome) || (onlyStyle && style !== onlyStyle)) continue
        const lib = new MaterialLibrary()
        lib.applyFinishes(spec.finishes)
        const ground = makeGround(spec.site, spec.site.boundary ? Object.values(spec.levels[0].corners) : undefined)
        const shell = buildHome(spec, lib, ground)
        const items = new Map(spec.furniture?.map(item => [item.id, item]))
        const obstacles = [], anchors = []
        try {
          const furniture = await placeFurniture(spec, lib, shell, ground, { tier: 'low', batch: false, configurableKitchen: true,
            onFurnitureBounds(holder, bounds) {
              const { x, y: baseY, z } = holder.position
              const item = items.get(holder.userData.item)
              if (!item || nonOccupyingTypes.has(item.type) && !item.p?.lean) return
              obstacles.push({ bounds, inverse: holder.matrixWorld.clone().invert(), baseY })
              const zone = zones.get(item.type)
              if (zone || item.id === 'window-nook-bench') anchors.push({ x, z, zone: zone ?? 'window seating',
                id: item.id, room: shell.rooms.find(r => Math.abs(r.floorY - baseY) < 0.15 && pointInPoly(x, z, r.poly)) })
            },
          })
          const geometry = visibleGeometry([shell.root, furniture], new Set(shell.walkables))
          const measure = cameraAudit(geometry, pointInPoly, shell.rooms, spec.platforms ?? [], anchors)
          try {
            for (const room of shell.rooms.filter(r => mainRooms.has(r.kind))) {
              const points = standingPoints(room, shell, geometry.floor, pointInPoly, obstacles)
              const level = room.level
              for (const [width, height] of freeViewports) {
                const fov = walkViewFov(62, width / height)
                const worst = [], worstPositions = []
                let over = 0
                for (const pos of points) {
                  let highest
                  for (let yaw = 0; yaw < 360; yaw += 45) for (const pitch of pitchAngles) {
                    const id = [level, room.id, pos[0], pos[2], yaw, pitch].join('_')
                    const pose = { id, pos, yaw, pitch, fov, width, height }
                    const { lowerBare } = measure(pose)
                    if (lowerBare > 0.45) over++
                    const measured = { ...pose, lowerBare }
                    if (!highest || highest.lowerBare < lowerBare) highest = measured
                    if (worst.length < 5 || lowerBare > worst.at(-1).lowerBare) {
                      worst.push(measured)
                      worst.sort((a, b) => b.lowerBare - a.lowerBare)
                      if (worst.length > 5) worst.pop()
                    }
                  }
                  if (width === freeViewports[0][0]) {
                    worstPositions.push(highest)
                    worstPositions.sort((a, b) => b.lowerBare - a.lowerBare)
                    if (worstPositions.length > 10) worstPositions.pop()
                  }
                }
                for (const pose of new Set([...worst, ...worstPositions])) Object.assign(pose, measure(pose, true))
                const poses = points.length * 8 * pitchAngles.length
                results.push({ home, style, level, room: room.id, name: room.name, width, height, poses, over, worst, worstPositions })
              }
            }
            if (home === ownerReference.home && style === ownerReference.style) {
              for (const [width, height] of freeViewports) {
                const pose = { ...ownerReference, width, height, fov: ownerFov(width, height) }
                references.push({ ...pose, ...measure(pose, true) })
              }
            }
          } finally {
            geometry.floor.geometry.dispose()
            geometry.body.geometry.dispose()
          }
        } finally { shell.dispose() }
        await onProgress(home, style, { results, references })
      }
    })
    if (!results.length) throw new Error('No room samples match the audit selection')
    return { results, references }
  } finally { await server.close() }
}
