import * as THREE from 'three'
import { unzlibSync } from 'fflate'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { pointInPoly, signedArea } from '../builder/geo'
import { assetUrl } from '../engine/materials'
import type { SiteGeography } from '../engine/sky'
import type { SiteSpec, V2, ViewSpec } from '../model/spec'
import type { GroundFn } from './terrain'
import { drapePolygon } from './terrain'
import { pathSides } from './groundMaterial'
import { roadAsphalt } from './siteContext'
import { decodePalisadesDem, makePalisadesBackdrop, samplePalisadesPlane } from './palisadesDem'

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
}

const { clamp, lerp, smoothstep, radToDeg } = THREE.MathUtils

export async function loadPrivateParcel(signal: AbortSignal) {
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
  const far = decodePalisadesDem(data.slice(nearEnd))
  return makePrivateParcel(metadata, near, far)
}

export type PrivateParcel = ReturnType<typeof makePrivateParcel>

function makePrivateParcel(m: ParcelMetadata, near: Uint16Array, far: ReturnType<typeof decodePalisadesDem>) {
  const cos = Math.cos(m.location.yaw), sin = Math.sin(m.location.yaw)
  const raster = (x: number, z: number) => [m.origin[0] + cos*x + sin*z, m.origin[1] - sin*x + cos*z] as const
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
  const driveX = 1.68
  const driveTop = 4.9
  const driveEnd = m.roadZ - 2.76
  const driveEndY = natural(driveX, driveEnd)
  const driveHalf = 1.765
  const ground: GroundFn = (x, z) => {
    const h = natural(x, z)
    if (x < left-5 || x > right+5 || z < back-5 || z > driveEnd+1.4) return h
    const inside = pointInPoly(x, z, m.boundary)
    const side = Math.max(left-x, x-right, back-z, 0)
    const padDistance = Math.max(side, z-front)
    const yard = inside ? lerp(0, h, smoothstep(padDistance, 0, z > front && side < z-front ? 3.9 : 1.2)) : h
    if (z < driveTop-1.2 || z > driveEnd+1.1 || Math.abs(x-driveX) > driveHalf+1.1) return yard
    const drive = lerp(0, driveEndY, clamp((z-driveTop)/(driveEnd-driveTop), 0, 1))
    const apron = (1-smoothstep(Math.abs(x-driveX), driveHalf, driveHalf+1.05))
      * smoothstep(z, driveTop-1.2, driveTop) * (1-smoothstep(z, driveEnd, driveEnd+1.05))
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

  const site = (original: SiteSpec): SiteSpec => {
    const drive = original.paths?.find(({ id }) => id === 'drive')
    const paths = (original.paths ?? []).filter((p) => p.id !== 'drive')
      .map((p) => ({ ...p, pts: clip(p.pts, p.width*0.5+0.1, false) }))
      .filter(({ pts }) => pts.length >= 2)
    if (drive) paths.unshift({ ...drive, pts: [drive.pts[0], [driveX, driveTop], [driveX, driveEnd]] })
    const beds = (original.beds ?? []).map((b) => ({ ...b, poly: clip(b.poly, 0.2, true) }))
      .filter(({ poly }) => poly.length >= 3 && Math.abs(signedArea(poly)) > 0.25)
    return { ...original, boundary: m.boundary, paths, beds, forest: undefined,
      trees: original.trees?.filter(({x,z}) => contains([x,z])),
      slope: { toward: radToDeg(Math.atan2(m.ocean[0], m.ocean[1])), grade: original.slope?.grade ?? 0.15, drop: 1.5-m.sea } }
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
  const backdrop = makePalisadesBackdrop(far, undefined, m.sea, ground, '', 'gravel', raster)
  const offshore = (x: number, z: number) => {
    const [e,s] = raster(x,z)
    return samplePalisadesPlane(far.coastAndDrainage, e, s, 128) > 118 && natural(x,z) < m.sea-1
  }

  function* buildContext(compact: boolean, terrainHeight: GroundFn = ground) {
    const meshes: THREE.Mesh[] = []
    const pavement = roadAsphalt()
    const roadParts: THREE.BufferGeometry[] = []
    for (const { points, width } of m.roads) {
      yield
      const [left, right] = pathSides(points, width / 2)
      const positions: number[] = [], indices: number[] = [], uvs: number[] = [], edges: number[] = [], colors: number[] = []
      const tint = new THREE.Color('#4d4a47')
      const across = compact ? 4 : 6
      for (let i = 1; i < points.length; i++) {
        const [ax, az] = points[i-1], [bx, bz] = points[i]
        if (Math.min(ax, bx) > 145 || Math.max(ax, bx) < -145 || Math.min(az, bz) > 145 || Math.max(az, bz) < -145) continue
        const rows = Math.max(1, Math.ceil(Math.hypot(bx-ax, bz-az) / (compact ? 1.5 : 1)))
        const start = positions.length / 3
        for (let j = 0; j <= rows; j++) {
          const t = j / rows
          const lx = lerp(left[i-1][0], left[i][0], t), lz = lerp(left[i-1][1], left[i][1], t)
          const rx = lerp(right[i-1][0], right[i][0], t), rz = lerp(right[i-1][1], right[i][1], t)
          for (let k = 0; k <= across; k++) {
            const x = lerp(lx, rx, k/across), z = lerp(lz, rz, k/across)
            positions.push(x, terrainHeight(x,z) + 0.075, z)
            uvs.push(x, -z)
            edges.push(2*k/across-1)
            colors.push(tint.r, tint.g, tint.b)
            if (j && k) {
              const d = start + j*(across+1)+k, c = d-1, b = d-across-1, a = b-1
              indices.push(a,c,b,b,c,d)
            }
          }
        }
      }
      if (!indices.length) continue
      const geometry = new THREE.BufferGeometry()
      geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
      geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
      geometry.setAttribute('roadEdge', new THREE.Float32BufferAttribute(edges, 1))
      geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
      geometry.setIndex(indices)
      geometry.computeVertexNormals()
      roadParts.push(geometry)
    }
    addBatch('County street centrelines', pavement, roadParts)

    const walls = new THREE.MeshStandardMaterial({ color: '#ad9d8a', roughness: 0.94 })
    const concrete: THREE.BufferGeometry[] = []
    // Retain cut and fill beside and behind the pad. The front stays open for
    // the driveway, front entry and the graded transition to the street.
    for (const [a,b] of [[m.pad[0],m.pad[1]],[m.pad[1],m.pad[2]],[m.pad[3],m.pad[0]]]) {
      const dx = b[0]-a[0], dz = b[1]-a[1]
      const length = Math.hypot(dx,dz)
      const nx = dz/length, nz = -dx/length
      for (let i = 0; i < Math.ceil(length); i++) {
        const n = Math.ceil(length), u = i/n, v = (i+1)/n
        const x = a[0]+dx*u+nx*0.48, z = a[1]+dz*u+nz*0.48
        const x1 = a[0]+dx*v+nx*0.48, z1 = a[1]+dz*v+nz*0.48
        const grade = (ground(x+nx*0.63,z+nz*0.63)+ground(x1+nx*0.63,z1+nz*0.63))/2
        if (Math.abs(grade) < 0.28) continue
        const top = (grade < 0 ? 0.12 : grade+0.14)
        const bottom = Math.min(grade-0.23,-0.2)
        const piece = new THREE.BoxGeometry(length/n + 0.012, top-bottom, 0.24)
        piece.rotateY(-Math.atan2(dz,dx))
        piece.translate((x+x1)/2,(top+bottom)/2,(z+z1)/2)
        concrete.push(piece)
      }
    }
    addBatch('Conceptual cut and fill retaining', walls, concrete)

    const footprintMaterial = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.96, side: THREE.DoubleSide })
    const houses: THREE.BufferGeometry[] = []
    for (const [i, { points, height }] of m.buildings.entries()) {
      if (i % 8 === 0) yield
      const cx = points.reduce((s,p) => s+p[0],0)/points.length
      const cz = points.reduce((s,p) => s+p[1],0)/points.length
      if (compact && Math.hypot(cx-7.8,cz) > 105) continue
      const outline = signedArea(points) < 0 ? points.slice().reverse() : points
      const contour = outline.map(([x,z]) => new THREE.Vector2(x,z))
      const base = Math.max(...outline.map(([x,z]) => terrainHeight(x,z)))
      const roof = base+height
      const positions: number[] = [], colours: number[] = []
      const tint = 0.87 + (i*97 % 17)*0.015
      const facade = new THREE.Color('#b6ad9b').multiplyScalar(tint)
      const roofing = new THREE.Color(i % 3 ? '#6f665c' : '#908275').multiplyScalar(tint)
      const vertex = ([x,z]: V2, y: number, colour: THREE.Color) => {
        positions.push(x,y,z)
        colours.push(colour.r,colour.g,colour.b)
      }
      for (const tri of THREE.ShapeUtils.triangulateShape(contour, [])) {
        for (const j of tri.reverse()) vertex(outline[j],roof,roofing)
      }
      for (const [j,a] of outline.entries()) {
        const b = outline[(j+1)%outline.length]
        // Sample along each wall as well as its corners. A straight bottom
        // edge can bridge a hollow in the hillside even when both ends touch.
        const steps = Math.max(1, Math.ceil(Math.hypot(b[0]-a[0], b[1]-a[1]) / (compact ? 2.8 : 2)))
        let previous = a, py = terrainHeight(...a)-0.55
        for (let k = 1; k <= steps; k++) {
          const next: V2 = [lerp(a[0],b[0],k/steps), lerp(a[1],b[1],k/steps)]
          const ny = terrainHeight(...next)-0.55
          vertex(previous,roof,facade); vertex(next,roof,facade); vertex(previous,py,facade)
          vertex(next,roof,facade); vertex(next,ny,facade); vertex(previous,py,facade)
          previous = next
          py = ny
        }
      }
      const mass = new THREE.BufferGeometry()
      mass.setAttribute('position',new THREE.Float32BufferAttribute(positions,3))
      mass.setAttribute('color',new THREE.Float32BufferAttribute(colours,3))
      mass.computeVertexNormals()
      houses.push(mass)
    }
    addBatch('County footprint context', footprintMaterial, houses)

    // A subtle map line locates the lot corners from the roof and site views.
    const lotLine = new THREE.MeshStandardMaterial({ color: '#b3a589', roughness: 0.96 })
    const bounds = m.boundary.map((a,i) => {
      const b = m.boundary[(i+1)%m.boundary.length]
      const [l,r] = pathSides([a,b],0.055)
      return drapePolygon([...l,...r.reverse()], terrainHeight, lotLine, 0.055, 0.55).geometry
    })
    addBatch('Parcel boundary', lotLine, bounds)
    return meshes

    function addBatch(name: string, material: THREE.Material, parts: THREE.BufferGeometry[]) {
      const geometry = parts.length ? mergeGeometries(parts) : null
      for (const part of parts) part.dispose()
      if (!geometry) { material.dispose(); return }
      const mesh = new THREE.Mesh(geometry, material)
      mesh.name = name
      mesh.receiveShadow = true
      mesh.castShadow = name !== 'County street centrelines' && name !== 'Parcel boundary'
      mesh.userData.pathMaterial = material
      meshes.push(mesh)
    }
  }

  return { site, ground, backdrop, offshore, views, sea: m.sea, seaBearing, location: m.location, buildContext }
}
