import {
  BufferGeometry, CylinderGeometry, Float32BufferAttribute, LatheGeometry,
  PlaneGeometry, ShapeUtils, Vector2, Vector3,
} from 'three';

const normal = new Vector3();
const edge = new Vector3();
const axis = new Vector3(0, 1, 0);

// Extrusion along local Y. X/Z profiles use counterclockwise winding in the X/Z plane.
function section(outer, inner = null, smoothCorners = false) {
  const positions = [], normals = [], uv = [], color = [], indices = [];
  function vertex(x, y, z, nx, ny, nz, u, v) {
    const index = positions.length / 3;
    positions.push(x, y, z);
    normals.push(nx, ny, nz);
    uv.push(u, v);
    const ao = y < 0 ? .81 : .96;
    color.push(ao, ao, ao);
    return index;
  }
  function quad(a, b, c, d) {
    indices.push(a, b, c, a, c, d);
  }
  function shell(profile, flip) {
    const count = profile.length;
    const outward = profile.map(([x, z], i) => {
      const [nx, nz] = profile[(i + 1) % count];
      return new Vector3(nz - z, 0, x - nx).normalize();
    });
    for (let i = 0; i < count; i++) {
      const j = (i + 1) % count;
      const [x, z] = profile[i], [nx, nz] = profile[j];
      const n = outward[i];
      const start = smoothCorners ? n.clone().add(outward[(i + count - 1) % count]).normalize() : n;
      const end = smoothCorners ? n.clone().add(outward[j]).normalize() : n;
      const sign = flip ? -1 : 1;
      const a = vertex(x, -.5, z, start.x * sign, 0, start.z * sign, 0, 0);
      const b = vertex(x, .5, z, start.x * sign, 0, start.z * sign, 0, 1);
      const c = vertex(nx, .5, nz, end.x * sign, 0, end.z * sign, 1, 1);
      const d = vertex(nx, -.5, nz, end.x * sign, 0, end.z * sign, 1, 0);
      if (flip) quad(d, c, b, a);
      else quad(a, b, c, d);
    }
  }
  shell(outer, false);
  if (inner) shell(inner, true);
  for (const y of [-.5, .5]) {
    const cap = ([x, z]) => vertex(x, y, z, 0, y * 2, 0, x + .5, z + .5);
    const rim = outer.map(cap);
    if (inner) {
      const opening = inner.map(cap);
      for (let i = 0; i < rim.length; i++) {
        const j = (i + 1) % rim.length;
        if (y < 0) quad(rim[i], rim[j], opening[j], opening[i]);
        else quad(rim[j], rim[i], opening[i], opening[j]);
      }
    } else {
      for (const [a, b, c] of ShapeUtils.triangulateShape(outer.map(([x,z]) => new Vector2(x,z)), [])) {
        if (y < 0) indices.push(rim[a], rim[b], rim[c]);
        else indices.push(rim[a], rim[c], rim[b]);
      }
    }
  }
  return buffer(positions, indices, normals, uv, color);
}

function buffer(positions, indices, normals, uv, color) {
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(positions, 3));
  g.setIndex(indices);
  if (normals) g.setAttribute('normal', new Float32BufferAttribute(normals, 3));
  else g.computeVertexNormals();
  if (uv) g.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  if (color) g.setAttribute('color', new Float32BufferAttribute(color, 3));
  return g;
}

function roundedProfile(size, radius, segments) {
  const points = [];
  for (let corner = 0; corner < 4; corner++) {
    const direction = (corner + .5) * Math.PI / 2;
    const x = Math.sign(Math.cos(direction)) * (size / 2 - radius);
    const z = Math.sign(Math.sin(direction)) * (size / 2 - radius);
    for (let step = 0; step <= segments; step++) {
      const angle = (corner + step / segments) * Math.PI / 2;
      points.push([x + Math.cos(angle) * radius, z + Math.sin(angle) * radius]);
    }
  }
  return points;
}

// Two turns of rolled flight on the pier shaft, including the top and bottom surfaces.
function pierFlight() {
  const positions = [], uv = [], indices = [];
  const steps = 34;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const theta = t * Math.PI * 4.15;
    const radius = .055 + .147 * Math.sin(Math.PI * Math.min(t * 7, (1 - t) * 7, .5));
    const y = -.39 + t * .5;
    for (const [r, h] of [[.05, -.009], [radius, -.009], [.05, .009], [radius, .009]]) {
      positions.push(Math.cos(theta) * r, y + h, Math.sin(theta) * r);
      uv.push(r / .21, t);
    }
    if (!i) continue;
    const a = (i - 1) * 4, b = a + 4;
    indices.push(
      a, a+1, b+1, a, b+1, b,
      a+2, b+3, a+3, a+2, b+2, b+3,
      a+1, a+3, b+3, a+1, b+3, b+1,
      a, b, b+2, a, b+2, a+2,
    );
  }
  indices.push(0, 2, 1, 1, 2, 3);
  const last = steps * 4;
  indices.push(last, last+1, last+2, last+1, last+3, last+2);
  // Use flat normals across the thin flight edge and independent normals across its faces.
  const g = buffer(positions, indices, null, uv).toNonIndexed();
  g.computeVertexNormals();
  return g;
}

function deckProfile() {
  const positions = [], uv = [], indices = [], normals = [];
  const outline = [[0, .5], [.24, .5], [.38, -.5], [.67, -.5], [.81, .5], [1, .5]];
  for (let i = 0; i < outline.length - 1; i++) {
    const [x, y] = outline[i], [endX, endY] = outline[i + 1];
    normal.set(-(endY - y), endX - x, 0).normalize();
    positions.push(x-.5, y, -.5, x-.5, y, .5, endX-.5, endY, .5, endX-.5, endY, -.5);
    for (let n = 0; n < 4; n++) normals.push(normal.x, normal.y, normal.z);
    uv.push(x, 0, x, 1, endX, 1, endX, 0);
    const a = i * 4;
    indices.push(a, a+1, a+2, a, a+2, a+3);
  }
  return buffer(positions, indices, normals, uv);
}

function fastener(contour) {
  const mesh = new LatheGeometry(contour.map(([x, y]) => new Vector2(x, y)), 6).toNonIndexed();
  mesh.computeVertexNormals();
  return mesh;
}

export function makeGeometry() {
  const box = section([[-.5,-.5], [.5,-.5], [.5,.5], [-.5,.5]]);
  const tube = section(roundedProfile(.1016, .012, 3), roundedProfile(.0896, .006, 3), true);
  const slat = section(roundedProfile(1, .095, 1));
  const plinth = section(roundedProfile(1, .012, 2));
  const channel = section([
    [-.5,-.5], [.5,-.5], [.5,-.32], [.5,-.22], [-.32,-.22],
    [-.32,.22], [.5,.22], [.5,.5], [-.5,.5],
  ]);
  const gusset = section([[-.5,-.5],[.5,-.5],[-.5,.5]]);
  const round = new CylinderGeometry(.5, .5, 1, 12);
  const cone = new CylinderGeometry(.5, .36, 1, 12);
  const deck = deckProfile();
  const helix = pierFlight();
  const bolt = fastener([[0,0],[1,0],[1,.19],[.76,.23],[.75,.54],[.53,.77],[0,.79]]);
  const rivet = fastener([[1,0],[1,.15],[.64,.57],[0,.67]]);
  const pane = new PlaneGeometry();
  return { box, tube, slat, plinth, channel, gusset, round, cone, deck, helix, bolt, rivet, pane };
}

export function along(from, to, q) {
  edge.subVectors(to, from);
  q.setFromUnitVectors(axis, edge.normalize());
  return q;
}
