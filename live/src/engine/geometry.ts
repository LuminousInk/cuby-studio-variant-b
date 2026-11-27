import * as THREE from 'three'

function isInstanceAttribute(a: THREE.BufferAttribute | THREE.InterleavedBufferAttribute): boolean {
  return Boolean((a as THREE.InstancedBufferAttribute).isInstancedBufferAttribute || (a as unknown as THREE.GLBufferAttribute).isGLBufferAttribute)
}

/** Decode glTF attribute values before baking transforms or merging raw buffers. */
const floatCache = new WeakMap<THREE.BufferGeometry, THREE.BufferGeometry>()
export function floatGeometry(g: THREE.BufferGeometry): THREE.BufferGeometry {
  const hit = floatCache.get(g)
  if (hit) return hit
  const plain = Object.values(g.attributes).every((a) => !(a as THREE.InterleavedBufferAttribute).isInterleavedBufferAttribute && !a.normalized && (a as THREE.BufferAttribute).array instanceof Float32Array && !isInstanceAttribute(a))
  let out = g
  if (!plain) {
    out = new THREE.BufferGeometry()
    for (const [name, a] of Object.entries(g.attributes)) {
      if (isInstanceAttribute(a)) continue
      const n = a.count, k = a.itemSize, arr = new Float32Array(n * k)
      for (let i = 0; i < n; i++) for (let c = 0; c < k; c++) arr[i * k + c] = a.getComponent(i, c)
      out.setAttribute(name, new THREE.BufferAttribute(arr, k))
    }
    if (g.index) out.setIndex(new THREE.BufferAttribute(Uint32Array.from(g.index.array as ArrayLike<number>), 1))
    for (const gr of g.groups) out.addGroup(gr.start, gr.count, gr.materialIndex)
  }
  floatCache.set(g, out)
  return out
}

