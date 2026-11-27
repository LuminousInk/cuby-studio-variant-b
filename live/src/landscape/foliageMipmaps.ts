import type { Texture } from 'three'

/** Keep the visible area of filtered alpha-tested leaf cards close to the source atlas. */
export function preserveFoliageCoverage(texture: Texture, cutoff: number): void {
  const source = texture.image as HTMLImageElement | HTMLCanvasElement
  const { width, height } = source
  if (!width || !height) return
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (!ctx) return
  ctx.drawImage(source, 0, 0)
  const base = ctx.getImageData(0, 0, width, height)
  let covered = 0
  const threshold = Math.ceil(cutoff * 255)
  for (let i = 3; i < base.data.length; i += 4) {
    if (base.data[i] >= threshold) covered++
  }
  if (!covered || covered === width * height) return
  const coverage = covered / (width * height)
  const levels: ImageData[] = [base]
  const alphaCounts = new Uint32Array(256)
  while (canvas.width > 1 || canvas.height > 1) {
    canvas.width = Math.max(1, canvas.width >> 1)
    canvas.height = Math.max(1, canvas.height >> 1)
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(source, 0, 0, canvas.width, canvas.height)
    const mip = ctx.getImageData(0, 0, canvas.width, canvas.height)
    const desired = Math.round(canvas.width * canvas.height * coverage)
    alphaCounts.fill(0)
    for (let i = 3; i < mip.data.length; i += 4) alphaCounts[mip.data[i]]++
    let quantile = 255, visible = 0
    while (quantile > 0 && visible + alphaCounts[quantile] < desired) visible += alphaCounts[quantile--]
    // A small mip cannot reconstruct the leaf outline. Bound the gain so stray texels stay transparent.
    const scale = Math.min(2.2, threshold / Math.max(1, quantile))
    for (let i = 3; i < mip.data.length; i += 4) mip.data[i] *= scale
    levels.push(mip)
  }
  texture.mipmaps = levels
  texture.generateMipmaps = false
  texture.needsUpdate = true
}
