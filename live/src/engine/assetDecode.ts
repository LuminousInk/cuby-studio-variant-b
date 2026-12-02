import { DataUtils } from 'three'
import { inflateSync } from 'fflate'

type AtlasData = { data: Uint16Array | Uint32Array; width: number; height: number }

export interface AssetDecodeJobs {
  pack: { input: ArrayBuffer; result: (Blob | null)[] }
  inflate: { input: { compressed: Uint8Array; size: number }; result: Uint8Array }
  atlas: { input: { blob: Blob; width: number; height: number; compact: boolean; packed: boolean }; result: AtlasData }
}

export type MeshoptInput = { count: number; stride: number; source: Uint8Array; mode: string; filter: string }

export const decodeAsset: { [K in keyof AssetDecodeJobs]: (input: AssetDecodeJobs[K]['input']) => Promise<AssetDecodeJobs[K]['result']> } = {
  async pack(buffer) {
    // Three little-endian lengths followed by their original WebP bytes.
    const header = new DataView(buffer)
    let offset = 12
    const parts = Array.from({ length: 3 }, (_, i) => {
      const length = header.getUint32(i * 4, true)
      const part = length ? new Blob([new Uint8Array(buffer, offset, length)], { type: 'image/webp' }) : null
      offset += length
      return part
    })
    if (offset !== buffer.byteLength) throw new Error('Invalid texture pack')
    return parts
  },
  async inflate({ compressed, size }) {
    return inflateSync(compressed, { out: new Uint8Array(size) })
  },
  async atlas({ blob, width, height, compact, packed }) {
    const bitmap = await createImageBitmap(blob, { colorSpaceConversion: 'none' })
    try {
      if (bitmap.width !== width || bitmap.height !== height * 2) throw new Error('Invalid RGBE atlas dimensions')
      // The worker has no DOM. On the main thread use the original canvas path.
      const canvas = typeof document === 'undefined' ? new OffscreenCanvas(width, height * 2) : document.createElement('canvas')
      canvas.width = width
      canvas.height = height * 2
      const context = canvas.getContext('2d', { willReadFrequently: true }) as CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D | null
      if (!context) throw new Error('Could not decode RGBE atlas')
      context.drawImage(bitmap, 0, 0)
      const pixels = context.getImageData(0, 0, width, height * 2).data
      canvas.width = canvas.height = 0
      return repackAtlas(pixels, width, height, compact, packed)
    } finally { bitmap.close() }
  },
}

function repackAtlas(pixels: Uint8ClampedArray, width: number, height: number, compact: boolean, packed: boolean): AtlasData {
  const exponentOffset = width * height * 4
  if (packed) {
    // RGB9_E5 is linearly filterable in WebGL2 and uses half the storage of RGBA16F.
    // Preserve the atlas density on LA phones without adding a sampler or a variant on disk.
    const data = new Uint32Array(width * height)
    const exponents = Uint8Array.from({ length: 256 }, (_, e) => Math.max(0, Math.min(e - 113, 31)))
    const scales = Float32Array.from(exponents, (e, source) => 2 ** (source - 112 - e))
    for (let i = 0, p = 0; i < data.length; i++, p += 4) {
      const e = pixels[p + exponentOffset]
      if (!e) continue
      const scale = scales[e]
      const r = Math.min(511, Math.round(pixels[p] * scale))
      const g = Math.min(511, Math.round(pixels[p + 1] * scale))
      const b = Math.min(511, Math.round(pixels[p + 2] * scale))
      data[i] = (exponents[e] << 27) | (b << 18) | (g << 9) | r
    }
    return { data, width, height }
  }

  // The lower half of the WebP stores the exponent. Decode before filtering it as linear HDR.
  const outWidth = compact ? Math.ceil(width / 2) : width
  const outHeight = compact ? Math.ceil(height / 2) : height
  const data = new Uint16Array(outWidth * outHeight * 4)
  const toHalf = DataUtils.toHalfFloat
  const exponentScale = Float32Array.from({ length: 256 }, (_, i) => i === 0 ? 0 : 2 ** (i - 136))
  for (let y = 0; y < outHeight; y++) {
    for (let x = 0; x < outWidth; x++) {
      const i = (y * outWidth + x) * 4
      if (compact) {
        const a = 4 * (2 * y * width + 2 * x)
        const b = a + (2 * x + 1 < width ? 4 : 0)
        const c = a + (2 * y + 1 < height ? width * 4 : 0)
        const d = c + b - a
        const sa = exponentScale[pixels[a + exponentOffset]]
        const sb = exponentScale[pixels[b + exponentOffset]]
        const sc = exponentScale[pixels[c + exponentOffset]]
        const sd = exponentScale[pixels[d + exponentOffset]]
        for (let k = 0; k < 3; k++) {
          data[i + k] = toHalf(Math.min(65504, (pixels[a + k] * sa + pixels[b + k] * sb
            + pixels[c + k] * sc + pixels[d + k] * sd) * 0.25))
        }
      } else {
        const scale = exponentScale[pixels[i + exponentOffset]]
        for (let k = 0; k < 3; k++) data[i + k] = toHalf(Math.min(65504, pixels[i + k] * scale))
      }
      data[i + 3] = 0x3c00 // half-float 1
    }
  }
  return { data, width: outWidth, height: outHeight }
}
