import * as THREE from 'three'
import { unzlibSync } from 'fflate'
import { pointInPoly, signedArea } from '../builder/geo'
import { assetUrl, type MaterialLibrary } from '../engine/materials'
import type { SiteGeography } from '../engine/sky'
import type { HomeSpec, PathSpec, SiteSpec, V2, ViewSpec } from '../model/spec'
import type { GroundFn } from './terrain'
import { segmentDistance } from './groundMaterial'
import { buildParcelContext, parcelArrival, parcelFrontage } from './privateParcelContext'
import { decodePalisadesDem, makePalisadesBackdrop, samplePalisadesPlane } from './palisadesDem'
import { decodeTerrainImagery, registerTerrainImagery } from './terrainImagery'
import type { SurfaceData } from './terrainImagery'

interface Outline { points: V2[]; height: number }
interface Street { points: V2[]; width: number }
interface ParcelMetadata {
  location: SiteGeography
  origin: V2
  pad: V2[]
  boundary: V2[]
  sea: number
  ocean: V2
  canyon: V2
  ridge: V2
  roadZ: number
  roads: Street[]
  buildings: Outline[]
  nearSide: number
  nearExtent: number
  farBytes?: number
}

const { clamp, lerp, smoothstep, radToDeg } = THREE.MathUtils

export async function loadPrivateParcel(signal: AbortSignal, spec: HomeSpec) {
  const response = await fetch(assetUrl('terrain/la-rebuild-parcel.bin'), { signal })
  if (!response.ok) throw new Error('Private site asset is missing')
  const data = await response.arrayBuffer()
  const header = new DataView(data)
  if (header.getUint32(0) !== 0x4c415031) throw new Error('Private site asset has an invalid header')
  const metadataEnd = 12 + header.getUint32(4, true)
  const nearEnd = metadataEnd + header.getUint32(8, true)
  const metadata: ParcelMetadata = JSON.parse(new TextDecoder().decode(new Uint8Array(data, 12, metadataEnd - 12)))
  if (nearEnd >= data.byteLength || !Number.isInteger(metadata.nearSide) || metadata.nearSide < 2 || metadata.nearSide > 1000) {
    throw new Error('Private site asset has invalid dimensions')
  }
  const bytes = unzlibSync(new Uint8Array(data, metadataEnd, nearEnd - metadataEnd))
  if (bytes.length !== metadata.nearSide ** 2 * 2) throw new Error('Private near DEM has an invalid length')
  const near = new Uint16Array(metadata.nearSide ** 2)
  for (let row = 0; row < near.length; row += metadata.nearSide) {
    let height = 0
    for (let i = row; i < row + metadata.nearSide; i++) {
      height = (height + bytes[i] + (bytes[near.length + i] << 8)) & 65535
      near[i] = height
    }
  }
  const farEnd = metadata.farBytes ? nearEnd + metadata.farBytes : data.byteLength
  if (farEnd > data.byteLength || farEnd <= nearEnd) throw new Error('Private far DEM has an invalid length')
  const far = decodePalisadesDem(data.slice(nearEnd, farEnd))
  const surface = farEnd < data.byteLength ? decodeTerrainImagery(data.slice(farEnd)) : undefined
  return makePrivateParcel(metadata, near, far, spec, surface)
}

export type PrivateParcel = ReturnType<typeof makePrivateParcel>

function makePrivateParcel(m: ParcelMetadata, near: Uint16Array, far: ReturnType<typeof decodePalisadesDem>, spec: HomeSpec, surface?: SurfaceData) {
  const cos = Math.cos(m.location.yaw), sin = Math.sin(m.location.yaw)
  const raster = (x: number, z: number) => [m.origin[0] + cos*x + sin*z, m.origin[1] - sin*x + cos*z] as const
  const imagery = surface && registerTerrainImagery(surface, raster)
  const natural: GroundFn = (x, z) => {
    const [e, s] = raster(x, z)
    const edge = Math.max(Math.abs(e), Math.abs(s))
    const weight = smoothstep(edge, 395, 494)
    const high = weight < 1 ? samplePalisadesPlane(near, e, s, 65535, m.nearSide, m.nearExtent) : 0
    const low = weight > 0 ? samplePalisadesPlane(far.heights, e, s) : 0
    // The DEM shoreline is the land/water transition. Lower connected offshore cells
    // enough to expose the curved ocean surface beyond the near shoreline.
    const water = weight > 0 ? samplePalisadesPlane(far.coastAndDrainage, e, s, 128) : 0
    const perimeter = smoothstep(edge, 2820, 3000)
    return m.sea + lerp(lerp(high, low, weight)*0.01 - 3*smoothstep(water, 55, 128), -3, perimeter)
  }

  const [[left, back], , [right, front]] = m.pad
  const driveway = spec.site.paths?.find(({ id }) => id === 'drive')
  const [driveX, garageFront] = driveway?.pts[0] ?? [1.68, front]
  const driveTop = garageFront + 0.12
  const garageFloor = spec.levels.find(({ rooms }) => rooms.some(({ kind }) => kind === 'garage'))?.elevation
  const driveStartY = Math.max(0, (garageFloor ?? 0) - 0.064)
  const frontage = parcelFrontage(m.roads, m.roadZ, [driveX, driveTop])
  const { driveEnd } = frontage
  const driveEndY = natural(driveX, driveEnd)
  const driveHalf = (driveway?.width ?? 3.53) / 2
  const ground: GroundFn = (x, z) => {
    const h = natural(x, z)
    if (x < left-5 || x > right+5 || z < back-5 || z > driveEnd+1.4) return h
    const inside = pointInPoly(x, z, m.boundary)
    const side = Math.max(left-x, x-right, back-z, 0)
    const padDistance = Math.max(side, z-front)
    const yard = inside ? lerp(0, h, smoothstep(padDistance, 0, z > front && side < z-front ? 3.9 : 1.2)) : h
    if (z < driveTop-1.2 || z > driveEnd+1.1 || Math.abs(x-driveX) > driveHalf+1.1) return yard
    const drive = lerp(driveStartY, driveEndY, clamp((z-driveTop)/Math.max(0.1, driveEnd-driveTop), 0, 1))
    const apron = (1-smoothstep(Math.abs(x-driveX), driveHalf, driveHalf+1.05))
      * smoothstep(z, garageFront-1.1, garageFront-0.25) * (1-smoothstep(z, driveEnd, driveEnd+1.05))
    return lerp(yard, drive, apron)
  }

  const contains = ([x, z]: V2) => pointInPoly(x, z, m.boundary)
  const winding = Math.sign(signedArea(m.boundary))
  const edgeDistances = m.boundary.map(([x0,z0], i) => {
    const [x1,z1] = m.boundary[(i+1)%m.boundary.length]
    const dx = x1-x0, dz = z1-z0
    const scale = winding / Math.hypot(dx,dz)
    return ([x,z]: V2) => ((z-z0)*dx - (x-x0)*dz)*scale
  })
  const convex = edgeDistances.every((distance) => m.boundary.every((p) => distance(p) >= -0.004))
  const clip = (points: V2[], margin: number, closed: boolean) => {
    if (!convex) return points.every(contains) ? points : []
    let clipped = points
    for (const distance of edgeDistances) {
      const output: V2[] = []
      for (let i = 0; i < clipped.length; i++) {
        const b = clipped[i], next = distance(b) - margin
        if (i || closed) {
          const a = clipped[(i+clipped.length-1)%clipped.length], previous = distance(a) - margin
          if ((previous >= 0) !== (next >= 0)) {
            const t = previous/(previous-next)
            output.push([lerp(a[0],b[0],t),lerp(a[1],b[1],t)])
          }
        }
        if (next >= 0) output.push(b)
      }
      clipped = output
    }
    return clipped
  }

  const site = (original: SiteSpec, dressVerge = true): SiteSpec => {
    const arrival = parcelArrival(original, frontage, m.boundary)
    const paths = (original.paths ?? []).filter(({ id }) => id !== 'drive' && id !== 'walk')
      .map((p) => ({ ...p, pts: clip(p.pts, p.width*0.5+0.1, false) }))
      .filter(({ pts }) => pts.length >= 2)
    const beds = (original.beds ?? []).map((b) => ({ ...b, poly: clip(b.poly, 0.2, true) }))
      .filter(({ poly }) => poly.length >= 3 && Math.abs(signedArea(poly)) > 0.25)
    return { ...original, ground: 'lawn', boundary: m.boundary, turf: [m.boundary, arrival.verge], forest: undefined,
      paths: [...arrival.paths, ...paths], beds: dressVerge ? [...beds, ...arrival.frontBeds] : beds,
      trees: original.trees?.filter(({x,z}) => contains([x,z])),
      slope: { toward: radToDeg(Math.atan2(m.ocean[0], m.ocean[1])), grade: original.slope?.grade ?? 0.15, drop: 1.5-m.sea } }
  }

  const pathGround = (path: PathSpec, height: GroundFn): GroundFn => {
    if (path.id !== 'walk' && path.id !== 'drive') return ground
    // Meet the back of the sidewalk at its crossfall. The authored stair
    // lands on the same house-local grade that the platform builder uses.
    if (path.id === 'drive') return height
    const start = path.pts[0][1]
    return (x, z) => height(x, z) + 0.115 * smoothstep(z, start, Math.max(start + 0.15, frontage.back(x)))
  }

  const look = (id: string, name: string, direction: V2, targetHeight: number): ViewSpec => {
    const [x, z] = direction
    const length = Math.hypot(x, z)
    return { id, name, mode: 'orbit', pos: [7.8, 12, 0],
      target: [7.8 + 12*x/length, targetHeight, 12*z/length], fov: 56 }
  }
  const views = [
    look('site-coast', 'Coast', m.ocean, 9.1),
    look('site-canyon', 'Canyon', m.canyon, 6.6),
    look('site-ridge', 'Ridgeline', m.ridge, 10.1),
  ]
  const seaBearing = Math.atan2(m.ocean[0], m.ocean[1])
  const backdrop = makePalisadesBackdrop(far, undefined, m.sea, ground, '', 'lawn', raster)
  const offshore = (x: number, z: number) => {
    const [e,s] = raster(x,z)
    return samplePalisadesPlane(far.coastAndDrainage, e, s, 128) > 118 && natural(x,z) < m.sea-1
  }

  function buildContext(compact: boolean, height: GroundFn, renderSite: SiteSpec, lib: MaterialLibrary) {
    const buildings = m.buildings.map((building) => {
      // Keep the county footprint and its survey height when the nDSM has no matching patch.
      const measured = imagery?.masses.find(({ x, z, height }) =>
        Math.abs(height - building.height) < 2.8 && pointInPoly(x, z, building.points))
      return measured ? { ...building, height: measured.height } : building
    })
    const farCanopy = imagery?.canopy.filter(({ x, z, height, radius }) => {
      const distance = Math.hypot(x, z)
      if (distance < 82 || distance > 350 || height > 20 || natural(x, z) < m.sea + 10) return false
      if (roadsNear(x, z, radius)) return false
      return !buildings.some(({ points }) => pointInPoly(x, z, points))
    })
    return buildParcelContext(m.roads, buildings, m.pad, frontage, {
      paths: renderSite.paths ?? [],
      frontBeds: renderSite.beds?.filter((bed) => bed.id.startsWith('verge-')) ?? [],
      left: Math.min(...m.boundary.map(([x]) => x)),
      right: Math.max(...m.boundary.map(([x]) => x)),
    }, height, lib, compact, farCanopy && { trees: farCanopy, ground: natural })
  }

  function roadsNear(x: number, z: number, radius: number) {
    return m.roads.some(({ points, width }) => points.slice(1).some((point, i) =>
      segmentDistance(x, z, points[i], point) < width / 2 + radius))
  }

  return { site, ground, backdrop, imagery, offshore, views, sea: m.sea, seaBearing, location: m.location, buildContext, pathGround }
}
