import models from './assetModels.json'

export interface AssetModel {
  key: string
  studio?: boolean
  explicit?: boolean
  size?: readonly number[]
  front?: '+z' | '-z' | '+x' | '-x'
  styles?: readonly string[]
  rooms?: readonly string[]
  lod50?: boolean
}

export const ASSET_MODELS = models as Record<string, AssetModel[]>
export const packedAsset = (type: string, key: unknown): AssetModel | undefined =>
  typeof key === 'string' ? ASSET_MODELS[type]?.find((entry) => entry.lod50 && entry.key === key) : undefined

/** Dimensions after the model's front is oriented to local +Z. */
export function packedDimensions(model: AssetModel, p: Record<string, unknown> = {}): [number, number, number] {
  const [width, depth, height] = model.size!
  const sideFacing = model.front?.endsWith('x')
  const [w, d, h] = [sideFacing ? depth : width, sideFacing ? width : depth, height]
  return [
    typeof p.modelWidth === 'number' && p.modelWidth > 0 ? p.modelWidth : w,
    typeof p.modelDepth === 'number' && p.modelDepth > 0 ? p.modelDepth : d,
    typeof p.modelHeight === 'number' && p.modelHeight > 0 ? p.modelHeight : h,
  ]
}

/** Origin matches the catalog convention for the object's attachment surface. */
export function packedBounds(type: string, p: Record<string, unknown>) {
  const asset = packedAsset(type, p.model)
  if (!asset) return
  const [w, d, h] = packedDimensions(asset, p)
  const ceiling = type === 'pendant' || type === 'chandelier'
  const wall = ['art', 'mirror', 'curtain', 'wallSconce', 'towelRail'].includes(type)
  return {
    min: [-w / 2, ceiling ? -h : 0, wall ? 0 : -d / 2] as [number, number, number],
    max: [w / 2, ceiling ? 0 : h, wall ? d : d / 2] as [number, number, number],
  }
}
