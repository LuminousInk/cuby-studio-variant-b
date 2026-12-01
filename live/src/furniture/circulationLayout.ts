import type { FurnitureItem } from '../model/spec'

type RugPlacement = [id: string, x: number, z: number, length: number, width: number, rotation?: number, level?: string]

/** Large flatweaves anchor seating groups and low-pile runners follow work aisles. */
const FLOOR_TEXTILES: Record<string, RugPlacement[]> = {
  'woodland-modern': [
    ['rug-living', -2.65, 1.22, 3.88, 3.52],
    ['window-nook-rug', 0.81, -0.56, 7.02, 2.98, 90],
    ['great-work-runner', -3.88, -2.75, 3.40, 0.88, 90],
    ['great-island-runner', -1.80, -2.83, 3.74, 0.88, 90],
    ['prug', -7.64, 1.08, 4.06, 3.34],
    ['dining-flatweave', 5.55, 0.95, 4.85, 3.80],
  ],
  aspen: [
    ['lrug', 3.51, -3.58, 4.63, 3.97],
    ['fireside-flatweave', -0.37, -3.42, 2.96, 4.21],
    ['great-dining-rug', -3.08, 0.82, 4.94, 3.68],
    ['reading-rug', 4.33, 1.26, 3.10, 2.89],
    ['great-gallery-flatweave', 1.10, 0.75, 2.43, 2.98, 90],
    ['great-prep-runner', -3.77, -4.92, 3.72, 0.78],
    ['b3rug', -10.12, -4.15, 3.31, 3.45, 90],
    ['b2rug', -9.80, -0.37, 4.01, 2.63],
    ['mrug', -9.12, 3.70, 3.89, 2.58, 90],
    ['orug', 9.89, -1.12, 3.95, 3.18],
    ['office-desk-flatweave', 9.96, 1.86, 3.84, 1.98],
    ['arug', -17.03, -5.46, 3.55, 2.76, -20],
    ['adu-bed-flatweave', -17.74, -0.09, 4.84, 2.55, -20],
    ['w5rug', -8.92, 4.84, 2.86, 3.70, 0, 'lower'],
    ['bed5-reading-flatweave', -9.06, 7.70, 5.36, 1.96, 0, 'lower'],
    ['e6rug', 4.69, 8.13, 2.70, 3.48, 0, 'lower'],
    ['bed6-reading-flatweave', 4.65, 10.91, 5.57, 1.66, 0, 'lower'],
  ],
  'modern-farmhouse': [
    ['great-rug', 1.49, -2.80, 3.23, 4.23],
    ['hearth-reading-rug', -1.68, -2.81, 2.97, 4.23],
    ['dining-rug', -0.10, -7.84, 5.78, 3.58],
    ['kitchen-prep-runner', 5.15, -8.65, 2.93, 0.95],
    ['kitchen-island-flatweave', 5.19, -5.53, 2.91, 2.40],
    ['bed4-rug', 5.22, -1.98, 2.99, 3.38],
    ['bed2-rug', -9.10, -2.27, 3.88, 3.15, 90],
    ['bed3-rug', -5.29, -2.23, 3.88, 3.15, -90],
    ['primary-rug', -8.68, -7.88, 3.65, 3.94, 90],
  ],
  'desert-694': [
    ['rug-living', -1.63, 0.75, 3.32, 4.15],
    ['living-dining-flatweave', -4.69, 1.42, 2.56, 2.85],
    ['living-prep-runner', -3.01, -1.97, 5.70, 0.88],
    ['brug', 4.37, -1.73, 3.18, 2.53],
  ],
  'desert-1118': [
    ['living-rug', -4.62, 2.35, 3.14, 2.72, -90],
    ['great-dining-flatweave', -3.70, -0.76, 4.29, 2.70],
    ['great-side-runner', -1.80, 2.36, 2.95, 1.06, 90],
    ['great-work-runner', -3.78, -4.22, 3.99, 1.09],
    ['b3-rug', 4.21, 2.48, 3.43, 2.98, 180],
    ['b2-rug', 0.73, -3.33, 3.18, 2.78, -90],
    ['pri-rug', 4.29, -3.31, 3.24, 3.21],
  ],
}

const PRIVATE_TEXTILES: RugPlacement[] = import.meta.env.CUBY_PUBLIC === '1' ? [] : [
  ['living-rug', 9.38, 0.34, 3.49, 4.65],
  ['listing-island-runner', 6.71, 0.22, 4.64, 1.14, 90],
  ['listing-work-runner', 4.85, 0.44, 4.28, 0.78, 90],
  ['guest-rug', 13.48, 1.97, 1.65, 3.55, -90],
  ['primary-rug', 14.07, -3.90, 2.48, 3.52],
]

export function stageCirculation(home: string, inventory: FurnitureItem[]): FurnitureItem[] {
  const textiles = FLOOR_TEXTILES[home] ?? (import.meta.env.CUBY_PUBLIC !== '1' && home === 'la-rebuild' ? PRIVATE_TEXTILES : [])
  const replacements = new Map(textiles.map(([id, x, z, len, wid, rot = 0, level]): [string, FurnitureItem] =>
    [id, { id, type: 'rug', x, z, rot, level, p: { len, wid, pattern: 'jute', procedural: true } }]))
  const items = inventory.map(item => {
    const textile = replacements.get(item.id)
    if (!textile) return item
    replacements.delete(item.id)
    return { ...textile, level: textile.level ?? item.level }
  })
  return items.concat([...replacements.values()])
}
