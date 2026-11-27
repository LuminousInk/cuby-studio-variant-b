import { assetTexture } from '../engine/materials'

// Vite supplies these callbacks to EZ-Tree. Bark UVs are tiled in the geometry.
// The oak and pine foliage and the oak, willow and pine bark maps come from the EZ-Tree package.
export function getBarkTexture(bark: string, channel: string) {
  if (channel === 'color' || (channel === 'normal' && bark !== 'gum')) {
    return assetTexture(`trees/${bark}-bark-${channel}.webp`, channel === 'color')
  }
  return null
}

export function getLeafTexture(species: string) {
  return assetTexture(`trees/${species}-leaves.webp`)
}
