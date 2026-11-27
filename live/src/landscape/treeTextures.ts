import { assetTexture } from '../engine/materials'
import { preserveFoliageCoverage } from './foliageMipmaps'

export const LEAF_ALPHA = { oak: 0.40, olive: 0.35, pine: 0.34, eucalyptus: 0.34, jacaranda: 0.38 }

// Vite supplies these callbacks to EZ-Tree. Bark UVs are tiled in the geometry.
// The oak and pine foliage and the oak, willow and pine bark maps come from the EZ-Tree package.
export function getBarkTexture(bark: string, channel: string) {
  if (channel === 'color' || (channel === 'normal' && bark !== 'gum')) {
    return assetTexture(`trees/${bark}-bark-${channel}.webp`, channel === 'color')
  }
  return null
}

export function getLeafTexture(species: string) {
  const cutoff = LEAF_ALPHA[species as keyof typeof LEAF_ALPHA] ?? 0.36
  return assetTexture(`trees/${species}-leaves.webp`, true, 1, (texture) => preserveFoliageCoverage(texture, cutoff))
}
