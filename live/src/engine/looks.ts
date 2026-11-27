import { Data3DTexture, LinearFilter, MathUtils, RGBAFormat } from 'three'

export const LOOKS = ['Natural', 'Golden', 'Editorial'] as const
export type Look = typeof LOOKS[number]

/** Display-referred curves. Their influence tapers to zero at black and white. */
export function createLookLut(look: Look): Data3DTexture {
  const size = 17
  const data = new Uint8Array(size ** 3 * 4)
  const contrast = { Natural: 0.035, Golden: 0.045, Editorial: 0.13 }[look]
  const saturation = { Natural: 1.04, Golden: 1.06, Editorial: 0.91 }[look]
  const split = { Natural: 0, Golden: 0.025, Editorial: 0.015 }[look]
  const warmth = look === 'Golden' ? 0.018 : 0
  let offset = 0

  for (let b = 0; b < size; b++) {
    for (let g = 0; g < size; g++) {
      for (let r = 0; r < size; r++) {
        const rgb = [r, g, b].map((channel) => channel / (size - 1))
        const y = 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2]
        const weight = 4 * y * (1 - y)
        const tint = (warmth + split * (2 * y - 1)) * weight
        rgb.forEach((channel, i) => {
          const value = y + (channel - y) * saturation + (y - 0.5) * weight * contrast
          data[offset++] = Math.round(255 * MathUtils.clamp(value + tint * [1, 0.14, -1][i], 0, 1))
        })
        data[offset++] = 255
      }
    }
  }
  const texture = new Data3DTexture(data, size, size, size)
  texture.format = RGBAFormat
  texture.minFilter = texture.magFilter = LinearFilter
  texture.needsUpdate = true
  return texture
}
