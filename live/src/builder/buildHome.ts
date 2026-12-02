import * as THREE from 'three'
import type { HomeSpec, V2 } from '../model/spec'
import { finishSlices } from '../engine/sceneWork'
import type { MaterialLibrary } from '../engine/materials'
import { wallRoomKey } from '../model/wallFinish'
import type { PaintableFace } from '../model/wallFinish'
import { GeoBuilder, centroid, pointInPoly, signedArea, v3 } from './geo'
import { buildWall, wallFrames, type WallFrame } from './walls'
import { buildOpening, buildSconce, type GlazingPane } from './openings'
import { buildRoof, wallTopAt } from './roofs'
import { buildPlatform, buildStair, buildStairRail } from './platforms'
import { buildCeiling, buildFlatCeilingUnder, buildFloor, roomPoly } from './rooms'
import { normalizeSpec } from './normalize'

export interface Collider { a: V2; b: V2; r: number; y0: number; y1: number }

export interface RoomInfo { id: string; name: string; kind: string; level: string; poly: V2[]; center: V2; area: number; floorY: number }

interface WallSide {
  index: number
  ends: [V2, V2]
  outward: V2
}

/** Join segments with a common endpoint, plane and room into one paintable wall. */
function joinWallSides(sides: WallSide[], faces: Map<number, PaintableFace>): void {
  const parents = new Map<number, number>()
  const ends = new Map<string, number>()
  const root = (index: number): number => {
    while (parents.has(index)) index = parents.get(index)!
    return index
  }
  for (const { index, ends: points, outward } of sides) {
    const room = faces.get(index)!.room
    if (!room) continue
    for (const point of points) {
      const key = JSON.stringify([room, ...[...point, ...outward].map((v) => Math.round(v * 10_000))])
      const neighbor = ends.get(key)
      if (neighbor === undefined) { ends.set(key, index); continue }
      const a = root(index), b = root(neighbor)
      if (a !== b) parents.set(a, b)
    }
  }
  const walls = new Map<number, PaintableFace>()
  for (const { index } of sides) {
    const first = root(index), face = faces.get(index)!
    const existing = walls.get(first)
    if (!existing || face.id < existing.id) walls.set(first, face)
  }
  for (const { index } of sides) faces.set(index, walls.get(root(index))!)
}

export interface BuiltHome {
  root: THREE.Group
  walls: THREE.Group
  roofs: THREE.Group
  ceilings: THREE.Group
  base: THREE.Group
  colliders: Collider[]
  walkables: THREE.Mesh[]
  lightmapMeshes: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>[]
  wallFaces: Map<number, PaintableFace>
  rooms: RoomInfo[]
  wallFrames: Map<string, WallFrame[]>
  bounds: THREE.Box3
  footprint: V2[][]
  foundationContacts: { a: V2; b: V2; platform?: boolean }[]
  /** sconce light positions (world) for night lighting */
  sconces: { pos: THREE.Vector3; dir: THREE.Vector3 }[]
  glazedOpenings: { pos: THREE.Vector3; dir: THREE.Vector3; width: number }[]
  daylightOpenings: { id: string; level: string; pos: THREE.Vector3; inward: THREE.Vector3; width: number; height: number }[]
  windowGlazing: { id: string; level: string; room: string | null; outward: THREE.Vector3; panes: GlazingPane[] }[]
  dispose: () => void
}

export function buildHome(authored: HomeSpec, lib: MaterialLibrary, groundAt: (x: number, z: number) => number, lightmaps = false): BuiltHome {
  return finishSlices(buildHomeSlices(authored, lib, groundAt, lightmaps))
}

export function* buildHomeSlices(authored: HomeSpec, lib: MaterialLibrary, groundAt: (x: number, z: number) => number, lightmaps = false): Generator<void, BuiltHome> {
  const spec = normalizeSpec(authored)
  const mats = lib.m as unknown as Record<string, THREE.Material>
  if (spec.levels.some((level) => level.walls.some((wall) => wall.cladding === 'batten'))) lib.prepareBatten()
  if (spec.platforms?.some((platform) => platform.deckFinish === 'ipe')) lib.prepareIpeDeck()
  const gbRoof = new GeoBuilder(), gbCeil = new GeoBuilder()
  const colliders: Collider[] = []
  const rooms: RoomInfo[] = []
  const cutawayFrames = new Map<string, WallFrame[]>()
  const wallFaces: BuiltHome['wallFaces'] = new Map()
  const footprint: V2[][] = []
  const foundationContacts: BuiltHome['foundationContacts'] = []
  const sconces: BuiltHome['sconces'] = []
  const glazedOpenings: BuiltHome['glazedOpenings'] = []
  const daylightOpenings: BuiltHome['daylightOpenings'] = []
  const windowGlazing: BuiltHome['windowGlazing'] = []
  const skirt = 0.14
  const receivers: { level: string; walls: GeoBuilder; floors: GeoBuilder; ceilings: GeoBuilder }[] = []

  // platform-aware ground: stairs/posts land on platforms when they are above them
  const platformAt = (x: number, z: number): number | null => {
    let best: number | null = null
    for (const p of spec.platforms ?? []) {
      if (pointIn(x, z, p.poly)) best = best === null ? p.top : Math.max(best, p.top)
    }
    return best
  }
  const supportAt = (x: number, z: number) => platformAt(x, z) ?? groundAt(x, z)

  const levels = [...spec.levels].sort((a, b) => a.elevation - b.elevation)
  const batches = new Map(levels.map(({ id }) => [id, { walls: new GeoBuilder(), base: new GeoBuilder() }]))
  for (const [li, level] of levels.entries()) {
    const { walls: gbWalls, base: gbBase } = batches.get(level.id)!
    const above = levels.find((candidate) => candidate.elevation > level.elevation)
    const receiver = lightmaps ? { level: level.id, walls: new GeoBuilder(), floors: new GeoBuilder(), ceilings: new GeoBuilder() } : null
    if (receiver) receivers.push(receiver)
    const frames = wallFrames(level, spec.roofs, above)
    cutawayFrames.set(level.id, frames)
    const wallSides: WallSide[] = []
    const paintRooms = level.rooms.map((room) => {
      const poly = roomPoly(level, room)
      return { id: room.id, key: wallRoomKey(level.id, room.id), poly, area: Math.abs(signedArea(poly)) }
    }).sort((a, b) => a.area - b.area)
    for (const [wallIndex, f] of frames.entries()) {
      yield
      const builders = receiver ? [gbWalls, receiver.walls] : [gbWalls]
      const start = builders.map((builder) => new Map([...builder.buckets].map(([key, bucket]) => [key, bucket.vcount])))
      buildWall(f, { gb: gbWalls, interior: receiver?.walls, level, skirt, paintable: (side, needsRoom) => {
        // A wall graph already splits physical partitions at T-junctions. For open-plan
        // zones, use the room adjoining the greatest span of this side.
        const offset = (f.t / 2 + 0.035) * (side === 'left' ? 1 : -1)
        const points = [0.08, 0.25, 0.5, 0.75, 0.92].map((u) => [
          f.a[0] + f.dir[0] * f.len * u + f.nl[0] * offset,
          f.a[1] + f.dir[1] * f.len * u + f.nl[1] * offset,
        ])
        let room: string | null = null
        let coverage = 0
        for (const { key, poly } of paintRooms) {
          const inside = points.filter(([x, z]) => pointInPoly(x, z, poly)).length
          if (inside > coverage) { coverage = inside; room = key }
        }
        // Some raised facades have exterior cladding above an adjoining room.
        if (needsRoom && !room) return 0
        const index = wallFaces.size + 1
        wallFaces.set(index, { id: JSON.stringify([level.id, f.wall.id, side]), room })
        const sign = side === 'left' ? 1 : -1
        wallSides.push({ index, ends: side === 'left' ? f.left : f.right, outward: [sign * f.nl[0], sign * f.nl[1]] })
        return index
      } })
      for (const op of f.wall.openings ?? []) {
        const exterior = f.exterior && !op.interior
        const panes: GlazingPane[] | undefined = exterior ? [] : undefined
        buildOpening(gbWalls, f, op, level.elevation, exterior, panes)
        if (!panes?.length || !f.nOut) continue
        const [nx, nz] = f.nOut
        const inset = f.t / 2 + 0.06
        const x = f.a[0] + f.dir[0] * op.at - nx * inset
        const z = f.a[1] + f.dir[1] * op.at - nz * inset
        const room = paintRooms.find(({ poly }) => pointInPoly(x, z, poly))
        windowGlazing.push({ id: op.id, level: level.id, room: room?.id ?? null, outward: v3(nx, 0, nz), panes })
      }
      // colliders: solid centreline pieces between doors / full-height openings
      let segs: [number, number][] = [[0, f.len]]
      for (const op of f.wall.openings ?? []) {
        if (op.sill > 0.35) continue
        const s0 = op.at - op.width / 2 + 0.05, s1 = op.at + op.width / 2 - 0.05
        segs = segs.flatMap(([a, b]) => {
          const r: [number, number][] = []
          if (s0 > a) r.push([a, Math.min(b, s0)])
          if (s1 < b) r.push([Math.max(a, s1), b])
          return r
        })
      }
      for (const [s0, s1] of segs) if (s1 - s0 > 0.02) colliders.push({
        a: [f.a[0] + f.dir[0] * s0, f.a[1] + f.dir[1] * s0], b: [f.a[0] + f.dir[0] * s1, f.a[1] + f.dir[1] * s1],
        r: f.t / 2, y0: level.elevation - 0.5, y1: level.elevation + level.ceiling,
      })
      if (f.exterior) {
        const out = f.nOut!
        const offset = (p: V2, k: number): V2 => [p[0] + out[0] * k, p[1] + out[1] * k]
        const outSide = f.wall.outside === 'left' ? f.left : f.right
        const inSide = f.wall.outside === 'left' ? f.right : f.left
        const [a, b] = outSide.map((p) => offset(p, 0.012))
        const top = level.elevation - skirt
        const bottom = Math.min(-0.35, level.elevation - 0.35)
        const basePoly = [a, b, inSide[1], inSide[0]]
        if (li === 0) gbBase.prism('foundation', basePoly, bottom, top, { top: true })

        const len = Math.hypot(b[0] - a[0], b[1] - a[1])
        const forward = signedArea(basePoly) > 0
        // Match the existing prism's perimeter UVs where the exposed band extends below it.
        const uOffset = forward ? 0 : Math.hypot(inSide[1][0] - inSide[0][0], inSide[1][1] - inSide[0][1])
          + Math.hypot(b[0] - inSide[1][0], b[1] - inSide[1][1])
        const steps = Math.max(1, Math.ceil(len / 0.6))
        const marks = Array.from({ length: steps + 1 }, (_, i) => {
          const t = i / steps
          const p: V2 = [THREE.MathUtils.lerp(a[0], b[0], t), THREE.MathUtils.lerp(a[1], b[1], t)]
          const [x, z] = offset(p, 0.10)
          return { p, u: uOffset + (forward ? t : 1 - t) * len, grade: groundAt(x, z), covered: platformAt(x, z) !== null }
        })
        for (let i = 1; i <= steps; i++) {
          const start = marks[i - 1], end = marks[i]
          const nearGrade = Math.min(start.grade, end.grade) > top - 0.6 && Math.max(start.grade, end.grade) < top + 0.33
          if (nearGrade && !start.covered && !end.covered) foundationContacts.push({ a: start.p, b: end.p })
          if (li > 0 && (!nearGrade || start.covered || end.covered)) continue
          const cap = li === 0 ? bottom : top
          if (Math.min(start.grade, end.grade) >= cap - 0.015) continue
          const y0 = Math.min(cap, start.grade - 0.11), y1 = Math.min(cap, end.grade - 0.11)
          const [ax, az] = start.p, [bx, bz] = end.p
          const aLow = v3(ax, y0, az), bLow = v3(bx, y1, bz), aTop = v3(ax, cap, az), bTop = v3(bx, cap, bz)
          const u0 = start.u, u1 = end.u
          if (forward) {
            gbBase.quad('foundation', bLow, aLow, aTop, bTop, [u1, y1, u0, y0, u0, cap, u1, cap])
          } else {
            gbBase.quad('foundation', aLow, bLow, bTop, aTop, [u0, y0, u1, y1, u1, cap, u0, cap])
          }
        }
      }
      // exterior sconces either side of exterior doors and sliders
      if (f.exterior) {
        for (const op of f.wall.openings ?? []) {
          const out = f.nOut!
          if (op.kind === 'window' || op.kind === 'slider') {
            const inset = f.t / 2 + 0.035
            daylightOpenings.push({
              id: op.id,
              level: level.id,
              pos: v3(f.a[0] + f.dir[0] * op.at - out[0] * inset,
                level.elevation + (op.sill + op.head) / 2, f.a[1] + f.dir[1] * op.at - out[1] * inset),
              inward: v3(-out[0], 0, -out[1]),
              width: Math.max(0.15, op.width - 0.09),
              height: Math.max(0.15, op.head - op.sill - 0.09),
            })
          }
          if ((op.kind === 'slider' || op.kind === 'window') && op.width >= 1.5 && op.sill <= 0.9) {
            const inset = f.t / 2 + 0.16
            const pos = v3(f.a[0] + f.dir[0] * op.at + out[0] * inset,
              level.elevation + (op.sill + op.head) / 2, f.a[1] + f.dir[1] * op.at + out[1] * inset)
            glazedOpenings.push({ pos, dir: v3(out[0], 0, out[1]), width: op.width })
          }
          if (op.kind !== 'door' && op.kind !== 'slider' && op.kind !== 'pivot') continue
          for (const side of [-1, 1]) {
            const s = op.at + side * (op.width / 2 + 0.38)
            if (s < 0.3 || s > f.len - 0.3) continue
            const pos = v3(f.a[0] + f.dir[0] * s + out[0] * (f.t / 2 + 0.07), level.elevation + Math.min(op.head + 0.05, 2.15), f.a[1] + f.dir[1] * s + out[1] * (f.t / 2 + 0.07))
            buildSconce(gbWalls, pos, Math.atan2(f.dir[0], f.dir[1]))
            sconces.push({ pos, dir: v3(out[0], 0, out[1]) })
          }
        }
      }
      builders.forEach((builder, i) => builder.markWall(wallIndex + 1, start[i]))
    }
    for (const st of level.stairs ?? []) {
      if (!above) continue
      buildStair(gbBase, st.from, st.to, st.width, above.elevation, level.elevation, 'stair', false, true)
      // stringer walls / rails
      const dx = st.to[0] - st.from[0], dz = st.to[1] - st.from[1], L = Math.hypot(dx, dz)
      const nl: V2 = [dz / L, -dx / L]
      const sides = st.rail === 'both' ? [1, -1] : st.rail === 'left' ? [1] : st.rail === 'right' ? [-1] : []
      for (const sg of sides) {
        const a: V2 = [st.from[0] + nl[0] * sg * st.width / 2, st.from[1] + nl[1] * sg * st.width / 2]
        const b: V2 = [st.to[0] + nl[0] * sg * st.width / 2, st.to[1] + nl[1] * sg * st.width / 2]
        buildStairRail(gbBase, a, b, level.elevation, above.elevation)
      }
    }
    joinWallSides(wallSides, wallFaces)
    for (const { at: [x, z], size } of level.columns ?? []) {
      const top = wallTopAt(spec.roofs, x, z) ?? level.elevation + level.ceiling
      gbWalls.box('post', v3(x, (level.elevation + top) / 2, z), v3(size, top - level.elevation, size))
    }
    for (const room of level.rooms) {
      yield
      if (room.floorVisible !== false) buildFloor(receiver?.floors ?? gbBase, level, room)
      if (room.ceiling !== 'open') {
        if (above) buildFlatCeilingUnder(receiver?.ceilings ?? gbCeil, level, room, above)
        else buildCeiling(receiver?.ceilings ?? gbCeil, level, room, spec.roofs)
      }
      const poly = roomPoly(level, room)
      rooms.push({ id: room.id, name: room.name, kind: room.kind, level: level.id, poly, center: centroid(poly), area: Math.abs(signedArea(poly)), floorY: level.elevation })
      if (li === 0) footprint.push(poly)
      // Explicit slab thickness gives a mezzanine a visible edge. The built-in floors use a hidden underside.
      if (room.floorVisible !== false) {
        const slab = level.floorThickness !== undefined && level.elevation > levels[0].elevation
        gbBase.prism('foundation', signedArea(poly) > 0 ? poly : [...poly].reverse(),
          level.elevation - (level.floorThickness ?? 0.32), level.elevation - (slab ? 0 : 0.005),
          { top: false, sides: slab, bottom: true })
      }
    }
  }
  for (const r of spec.roofs) {
    yield
    buildRoof(r, { gb: gbRoof, groundAt: supportAt, roofs: spec.roofs, detail: spec.roofDetails?.[r.id] })
  }
  for (const p of spec.platforms ?? []) {
    yield
    const batch = batches.get(p.level ?? spec.levels[0].id) ?? batches.get(spec.levels[0].id)!
    buildPlatform(batch.base, p, groundAt)
    for (const [i, a] of p.poly.entries()) {
      const b = p.poly[(i + 1) % p.poly.length]
      const y = groundAt((a[0] + b[0]) / 2, (a[1] + b[1]) / 2)
      const bottom = p.thickness === undefined ? -0.4 : p.top - p.thickness
      if (y >= bottom - 0.14 && y < p.top + 0.1) foundationContacts.push({ a, b, platform: true })
    }
    for (const ei of p.railings ?? []) {
      const a = p.poly[ei % p.poly.length], b = p.poly[(ei + 1) % p.poly.length]
      colliders.push({ a, b, r: 0.05, y0: p.top, y1: p.top + 1 })
    }
  }

  const root = new THREE.Group(); root.name = 'home'
  const walls = new THREE.Group(); walls.name = 'walls'
  const roofs = gbRoof.build(mats, { name: 'roofs' })
  const ceilings = gbCeil.build(mats, { name: 'ceilings', castShadow: true })
  const base = new THREE.Group(); base.name = 'base'
  for (const [level, batch] of batches) {
    for (const parent of [walls, base]) {
      const kind = parent === walls ? 'walls' : 'base'
      const name = levels.length > 1 ? `${level}/${kind}` : kind
      yield
      const group = batch[kind].build(mats, { name })
      for (const mesh of [...group.children]) {
        mesh.userData.planLevel = level
        parent.add(mesh)
      }
    }
  }
  const lightmapMeshes: BuiltHome['lightmapMeshes'] = []
  for (const receiver of receivers) {
    for (const [kind, builder, parent] of [
      ['walls', receiver.walls, walls],
      ['floors', receiver.floors, base],
      ['ceilings', receiver.ceilings, ceilings],
    ] as const) {
      yield
      const group = builder.build(mats, { name: `${receiver.level}/${kind}` })
      for (const child of [...group.children]) {
        const mesh = child as BuiltHome['lightmapMeshes'][number]
        mesh.userData.lightmapLevel = receiver.level
        mesh.userData.planLevel = receiver.level
        lightmapMeshes.push(mesh)
        parent.add(mesh)
      }
    }
  }
  // glass never casts shadows and is drawn after opaque geometry
  for (const g of [walls, roofs, base]) g.traverse((o) => {
    if ((o as THREE.Mesh).isMesh && (o as THREE.Mesh).userData.matKey === 'glass') { o.castShadow = false; o.renderOrder = 2 }
    if ((o as THREE.Mesh).isMesh && (o as THREE.Mesh).userData.matKey === 'glow') { o.castShadow = false }
    // solar cells sit millimetres above their frames: self-shadowing there is pure acne, and their own shadow on the roof is negligible
    if ((o as THREE.Mesh).isMesh && ((o as THREE.Mesh).userData.matKey === 'solar' || (o as THREE.Mesh).userData.matKey === 'solarFrame')) { o.castShadow = false }
  })
  root.add(walls, roofs, ceilings, base)
  const walkables: THREE.Mesh[] = []
  base.traverse((o) => { if ((o as THREE.Mesh).isMesh) walkables.push(o as THREE.Mesh) })
  const bounds = new THREE.Box3().setFromObject(root)
  if (bounds.isEmpty()) bounds.setFromPoints([new THREE.Vector3(0, spec.levels[0].elevation, 0)])
  const dispose = () => root.traverse((o) => { if ((o as THREE.Mesh).isMesh) (o as THREE.Mesh).geometry.dispose() })
  return { root, walls, roofs, ceilings, base, colliders, walkables, lightmapMeshes, wallFaces, rooms, wallFrames: cutawayFrames, bounds, footprint, foundationContacts, sconces, glazedOpenings, daylightOpenings, windowGlazing, dispose }
}

function pointIn(x: number, z: number, poly: V2[]): boolean {
  let inside = false
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, zi] = poly[i], [xj, zj] = poly[j]
    if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside
  }
  return inside
}
