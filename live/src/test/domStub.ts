// Minimal browser globals so three's loaders and canvas drawing can run under vitest's node environment.
// Images never load (textures stay empty); canvas 2D calls are accepted and ignored. Geometry is unaffected.
const noop = (): void => {}
type Any = Record<string | symbol, unknown>
const ctx: Any = new Proxy(function () {} as unknown as Any, {
  get: (_t, k) => (k === 'measureText' ? () => ({ width: 10 }) : k === 'getImageData' ? (_x: number, _y: number, w: number, h: number) => ({ data: new Uint8ClampedArray(Math.max(1, w * h * 4)), width: w, height: h }) : ctx),
  apply: () => ctx,
  set: () => true,
})
const canvas = (): Any => ({ width: 1, height: 1, style: {}, getContext: () => ctx, addEventListener: noop, removeEventListener: noop, toDataURL: () => '' })
const img = (): Any => ({ style: {}, addEventListener: noop, removeEventListener: noop, setAttribute: noop })
const g = globalThis as unknown as Any
if (!g.document) {
  g.document = { createElement: (t: string) => (t === 'canvas' ? canvas() : img()), createElementNS: (_ns: string, t: string) => (t === 'canvas' ? canvas() : img()) }
}
if (!g.self) g.self = globalThis
export {}
