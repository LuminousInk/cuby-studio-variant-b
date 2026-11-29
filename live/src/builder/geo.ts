import * as THREE from 'three'
import type { CladdingZone, V2 } from '../model/spec'

// ---------------------------------------------------------------------------------------------
// GeoBuilder: accumulates triangles per material key and emits one merged mesh per material.
// All UVs are in metres (world-scale), so materials use repeat = 1 / tileSize.
// ---------------------------------------------------------------------------------------------

export interface WallRange {
  id: string
  zone: CladdingZone
  start: number
  count: number
}

export class Bucket {
  pos: number[] = []
  nrm: number[] = []
  uv: number[] = []
  wallEdges?: Map<number, V2>
  wallFaces?: Map<number, number>
  wallRanges?: WallRange[]
  wallVertices?: { from: number; to: number; id: number }[]
  idx: number[] = []
  get vcount(): number { return this.pos.length / 3 }
}

const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _n = new THREE.Vector3()

export interface UVFrame {
  origin: THREE.Vector3
  u: THREE.Vector3
  v: THREE.Vector3
  /** Metres above the cladding base and below the eave. */
  wallEdge?: (position: THREE.Vector3) => V2
  /** Index into the home's paintable wall sides. Zero is unpaintable. */
  wallFace?: number
}

export class GeoBuilder {
  buckets = new Map<string, Bucket>()

  markWall(id: number, starts: Map<string, number>): void {
    for (const [key, bucket] of this.buckets) {
      const from = starts.get(key) ?? 0
      if (from < bucket.vcount) (bucket.wallVertices ??= []).push({ from, to: bucket.vcount, id })
    }
  }

  bucket(key: string): Bucket {
    let b = this.buckets.get(key)
    if (!b) { b = new Bucket(); this.buckets.set(key, b) }
    return b
  }

  /** planar polygon (with holes) given in 3D, with an explicit uv frame (u,v axes in metres). Front = u x v. */
  polygon(key: string, pts: THREE.Vector3[], frame: UVFrame, holes: THREE.Vector3[][] = [], flip = false): void {
    if (pts.length < 3) return
    const to2 = (p: THREE.Vector3) => new THREE.Vector2(_a.copy(p).sub(frame.origin).dot(frame.u), _a.copy(p).sub(frame.origin).dot(frame.v))
    let c3 = pts
    let c2 = pts.map(to2)
    // Clipping can repeat the first point. Remove the closing point from both rings before
    // ShapeUtils mutates the projected ring, so triangulation and the source vertices stay aligned.
    if (c2[0].equals(c2[c2.length - 1])) { c3 = c3.slice(0, -1); c2.pop() }
    if (c2.length < 3) return
    // three/Earcut convention: contour counter-clockwise, holes clockwise -> triangles CCW in (u,v)
    if (THREE.ShapeUtils.isClockWise(c2)) { c3 = [...c3].reverse(); c2 = [...c2].reverse() }
    const h3: THREE.Vector3[][] = [], h2: THREE.Vector2[][] = []
    for (const h of holes) {
      let a3 = h, a2 = h.map(to2)
      if (a2.length > 1 && a2[0].equals(a2[a2.length - 1])) { a3 = a3.slice(0, -1); a2.pop() }
      if (a2.length < 3) continue
      if (!THREE.ShapeUtils.isClockWise(a2)) { a3 = [...a3].reverse(); a2 = [...a2].reverse() }
      h3.push(a3); h2.push(a2)
    }
    const tris = THREE.ShapeUtils.triangulateShape(c2, h2)
    const all = [...c3, ...h3.flat()]
    const all2 = [...c2, ...h2.flat()]
    const n = _n.copy(frame.u).cross(frame.v).normalize()
    if (flip) n.negate()
    const b = this.bucket(key)
    const base = b.vcount
    const edges = frame.wallEdge ? (b.wallEdges ??= new Map()) : undefined
    const faces = frame.wallFace ? (b.wallFaces ??= new Map()) : undefined
    for (let i = 0; i < all.length; i++) {
      b.pos.push(all[i].x, all[i].y, all[i].z)
      b.nrm.push(n.x, n.y, n.z)
      b.uv.push(all2[i].x, all2[i].y)
      if (edges && frame.wallEdge) edges.set(base + i, frame.wallEdge(all[i]))
      if (faces) faces.set(base + i, frame.wallFace!)
    }
    for (const t of tris) {
      if (flip) b.idx.push(base + t[0], base + t[2], base + t[1])
      else b.idx.push(base + t[0], base + t[1], base + t[2])
    }
  }

  /** Extrude a CCW section whose u × v points from start to end. */
  profile(key: string, start: THREE.Vector3, end: THREE.Vector3, u: THREE.Vector3, v: THREE.Vector3, section: V2[]): void {
    const ring = (at: THREE.Vector3) => section.map(([x, y]) => at.clone().addScaledVector(u, x).addScaledVector(v, y))
    const a = ring(start), b = ring(end)
    for (let i = 0; i < a.length; i++) {
      const j = (i + 1) % a.length
      this.quad(key, a[i], a[j], b[j], b[i])
    }
    this.polygon(key, a, { origin: start, u, v }, [], true)
    this.polygon(key, b, { origin: end, u, v })
  }

  /** quad p0,p1,p2,p3 (counter-clockwise seen from the front), uv from a frame or explicit */
  quad(key: string, p0: THREE.Vector3, p1: THREE.Vector3, p2: THREE.Vector3, p3: THREE.Vector3, uvs?: number[]): void {
    const b = this.bucket(key)
    const base = b.vcount
    _a.subVectors(p1, p0); _b.subVectors(p3, p0)
    const n = _n.crossVectors(_a, _b).normalize()
    let uv = uvs
    if (!uv) {
      const len = p0.distanceTo(p1), h = p0.distanceTo(p3)
      // keep vertical axis as v for walls; for floors pick x/z
      if (Math.abs(n.y) > 0.7) uv = [p0.x, p0.z, p1.x, p1.z, p2.x, p2.z, p3.x, p3.z]
      else uv = [0, 0, len, 0, len, h, 0, h]
    }
    for (const [i, p] of [p0, p1, p2, p3].entries()) {
      b.pos.push(p.x, p.y, p.z); b.nrm.push(n.x, n.y, n.z); b.uv.push(uv[i * 2], uv[i * 2 + 1])
    }
    b.idx.push(base, base + 1, base + 2, base, base + 2, base + 3)
  }

  /** oriented box: centre, size (x,y,z in local axes), rotation about Y (radians) + optional tilt matrix */
  box(key: string, center: THREE.Vector3, size: THREE.Vector3, rotY = 0, basis?: THREE.Matrix4): void {
    const hx = size.x / 2, hy = size.y / 2, hz = size.z / 2
    const m = basis ? basis.clone() : new THREE.Matrix4().makeRotationY(rotY)
    m.setPosition(center)
    const c = [
      [-hx, -hy, -hz], [hx, -hy, -hz], [hx, hy, -hz], [-hx, hy, -hz],
      [-hx, -hy, hz], [hx, -hy, hz], [hx, hy, hz], [-hx, hy, hz],
    ].map(([x, y, z]) => new THREE.Vector3(x, y, z).applyMatrix4(m))
    const faces: [number, number, number, number, number, number][] = [
      // indices, uv dims (u-size, v-size) as axis ids 0=x 1=y 2=z
      [4, 5, 6, 7, 0, 1], // +z
      [1, 0, 3, 2, 0, 1], // -z
      [5, 1, 2, 6, 2, 1], // +x
      [0, 4, 7, 3, 2, 1], // -x
      [7, 6, 2, 3, 0, 2], // +y
      [0, 1, 5, 4, 0, 2], // -y
    ]
    const dims = [size.x, size.y, size.z]
    for (const f of faces) {
      const du = dims[f[4]], dv = dims[f[5]]
      // world-ish offset so neighbouring boxes do not repeat identically
      const ou = (center.x + center.z) * 0.37, ov = center.y * 0.37
      this.quad(key, c[f[0]], c[f[1]], c[f[2]], c[f[3]], [ou, ov, ou + du, ov, ou + du, ov + dv, ou, ov + dv])
    }
  }

  /** vertical extrusion of a 2D polygon (x,z) between y0 and y1 (prism), with caps */
  prism(key: string, poly: V2[], y0: number, y1: number, caps: { top?: boolean; bottom?: boolean; sides?: boolean } = {}, capKey?: string): void {
    const ccw = signedArea(poly) > 0
    const P = ccw ? poly : [...poly].reverse()
    if (caps.sides !== false) {
      for (let i = 0; i < P.length; i++) {
        const [x0, z0] = P[i], [x1, z1] = P[(i + 1) % P.length]
        // CCW polygon in (x,z) with +y up: outward normal is to the right of the edge direction when viewed from above...
        const len = Math.hypot(x1 - x0, z1 - z0)
        const s0 = cumLen(P, i)
        this.quad(key,
          new THREE.Vector3(x1, y0, z1), new THREE.Vector3(x0, y0, z0), new THREE.Vector3(x0, y1, z0), new THREE.Vector3(x1, y1, z1),
          [s0 + len, y0, s0, y0, s0, y1, s0 + len, y1])
      }
    }
    const frameTop: UVFrame = { origin: new THREE.Vector3(0, y1, 0), u: new THREE.Vector3(1, 0, 0), v: new THREE.Vector3(0, 0, -1) }
    if (caps.top !== false) this.polygon(capKey ?? key, P.map(([x, z]) => new THREE.Vector3(x, y1, z)), frameTop)
    if (caps.bottom) this.polygon(capKey ?? key, P.map(([x, z]) => new THREE.Vector3(x, y0, z)), { origin: new THREE.Vector3(0, y0, 0), u: new THREE.Vector3(1, 0, 0), v: new THREE.Vector3(0, 0, 1) })
  }

  /** a cylinder between two points (posts, pipes, handles) */
  cylinder(key: string, a: THREE.Vector3, b: THREE.Vector3, r: number, seg = 10, caps = true): void {
    const dir = _c.subVectors(b, a)
    const len = dir.length()
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize())
    const g = new THREE.CylinderGeometry(r, r, len, seg, 1, !caps)
    g.applyQuaternion(q)
    g.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2)
    this.addGeometry(key, g, len)
  }

  /** append an arbitrary BufferGeometry (indexed or not); uv scaled by uvScale */
  addGeometry(key: string, g: THREE.BufferGeometry, uvScale = 1): void {
    const geo = g.index ? g : g
    const b = this.bucket(key)
    const base = b.vcount
    const p = geo.getAttribute('position'), n = geo.getAttribute('normal'), uv = geo.getAttribute('uv')
    for (let i = 0; i < p.count; i++) {
      b.pos.push(p.getX(i), p.getY(i), p.getZ(i))
      if (n) b.nrm.push(n.getX(i), n.getY(i), n.getZ(i)); else b.nrm.push(0, 1, 0)
      if (uv) b.uv.push(uv.getX(i) * uvScale, uv.getY(i) * uvScale); else b.uv.push(0, 0)
    }
    if (geo.index) for (let i = 0; i < geo.index.count; i++) b.idx.push(base + geo.index.getX(i))
    else for (let i = 0; i < p.count; i++) b.idx.push(base + i)
    g.dispose()
  }

  build(materials: Record<string, THREE.Material>, opts: { castShadow?: boolean; receiveShadow?: boolean; name?: string } = {}): THREE.Group {
    const group = new THREE.Group()
    group.name = opts.name ?? 'built'
    for (const [key, b] of this.buckets) {
      if (b.idx.length === 0) continue
      const mat = materials[key]
      if (!mat) { console.warn('GeoBuilder: no material for', key); continue }
      const g = new THREE.BufferGeometry()
      g.setAttribute('position', new THREE.Float32BufferAttribute(b.pos, 3))
      g.setAttribute('normal', new THREE.Float32BufferAttribute(b.nrm, 3))
      g.setAttribute('uv', new THREE.Float32BufferAttribute(b.uv, 2))
      if (b.wallFaces) {
        const faces = new Float32Array(b.vcount)
        for (const [vertex, face] of b.wallFaces) faces[vertex] = face
        g.setAttribute('wallFace', new THREE.BufferAttribute(faces, 1))
      }
      if (b.wallEdges) {
        // Small closure faces without eaves use an unoccluded default.
        const edges = new Float32Array(b.vcount * 2).fill(4)
        for (const [i, uv] of b.wallEdges) edges.set(uv, i * 2)
        g.setAttribute('uv1', new THREE.BufferAttribute(edges, 2))
      }
      if (b.wallVertices) {
        const owners = new Float32Array(b.vcount)
        for (const { from, to, id } of b.wallVertices) owners.fill(id, from, to)
        g.setAttribute('wallOwner', new THREE.BufferAttribute(owners, 1))
      }
      g.setIndex(b.vcount > 65535 ? new THREE.Uint32BufferAttribute(b.idx, 1) : new THREE.Uint16BufferAttribute(b.idx, 1))
      g.computeBoundingSphere()
      g.computeBoundingBox()
      const mesh = new THREE.Mesh(g, mat)
      mesh.name = `${group.name}:${key}`
      mesh.castShadow = opts.castShadow ?? true
      mesh.receiveShadow = opts.receiveShadow ?? true
      mesh.userData.matKey = key
      if (b.wallRanges) mesh.userData.wallRanges = b.wallRanges
      group.add(mesh)
    }
    return group
  }
}

// ---------------------------------------------------------------------------------------------
// 2D helpers
// ---------------------------------------------------------------------------------------------

export function signedArea(poly: V2[]): number {
  let a = 0
  for (let i = 0; i < poly.length; i++) {
    const [x0, z0] = poly[i], [x1, z1] = poly[(i + 1) % poly.length]
    a += x0 * z1 - x1 * z0
  }
  return a / 2
}

export function cumLen(poly: V2[], upto: number): number {
  let s = 0
  for (let i = 0; i < upto; i++) {
    const [x0, z0] = poly[i], [x1, z1] = poly[(i + 1) % poly.length]
    s += Math.hypot(x1 - x0, z1 - z0)
  }
  return s
}

export function centroid(poly: V2[]): V2 {
  let x = 0, z = 0, a = 0
  for (let i = 0; i < poly.length; i++) {
    const [x0, z0] = poly[i], [x1, z1] = poly[(i + 1) % poly.length]
    const c = x0 * z1 - x1 * z0
    a += c; x += (x0 + x1) * c; z += (z0 + z1) * c
  }
  if (Math.abs(a) < 1e-9) return [poly.reduce((s, p) => s + p[0], 0) / poly.length, poly.reduce((s, p) => s + p[1], 0) / poly.length]
  return [x / (3 * a), z / (3 * a)]
}

export function pointInPoly(x: number, z: number, poly: V2[]): boolean {
  let inside = false
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, zi] = poly[i], [xj, zj] = poly[j]
    if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside
  }
  return inside
}

/** intersection of infinite lines p + t*d and q + s*e; null if parallel */
export function lineIntersect(p: V2, d: V2, q: V2, e: V2): V2 | null {
  const den = d[0] * e[1] - d[1] * e[0]
  if (Math.abs(den) < 1e-9) return null
  const t = ((q[0] - p[0]) * e[1] - (q[1] - p[1]) * e[0]) / den
  return [p[0] + d[0] * t, p[1] + d[1] * t]
}

/** clip polygon to the half-plane a*x + b*z + c >= 0 (Sutherland–Hodgman) */
export function clipHalfPlane(poly: V2[], a: number, b: number, c: number): V2[] {
  const out: V2[] = []
  for (let i = 0; i < poly.length; i++) {
    const P = poly[i], Q = poly[(i + 1) % poly.length]
    const fp = a * P[0] + b * P[1] + c, fq = a * Q[0] + b * Q[1] + c
    if (fp >= 0) out.push(P)
    if ((fp >= 0) !== (fq >= 0)) {
      const t = fp / (fp - fq)
      out.push([P[0] + (Q[0] - P[0]) * t, P[1] + (Q[1] - P[1]) * t])
    }
  }
  return out
}

/** deterministic pseudo random */
export function mulberry(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export function v3(x: number, y: number, z: number): THREE.Vector3 { return new THREE.Vector3(x, y, z) }
