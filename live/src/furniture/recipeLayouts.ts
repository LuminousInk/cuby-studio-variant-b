import type { FurnitureItem } from '../model/spec'

/** Furniture placements and adjustments for staged seating, dining and terrace zones.
 * Models and finishes are resolved by the selected recipe package. */
export const RECIPE_LAYOUTS: Record<string, readonly FurnitureItem[]> = {
  'woodland-modern': [
    { id: 'window-nook-rug', type: 'rug', x: 0.33, z: -1.84, rot: 90, p: { pattern: 'jute', len: 4.47, wid: 2.20 } },
    { id: 'window-nook-chair', type: 'armchair', x: -0.52, z: -3.19, rot: 74, p: { len: 0.76, depth: 0.78 } },
    { id: 'window-nook-chair-pair', type: 'armchair', x: 0.79, z: -1.81, rot: -153, p: { len: 0.76, depth: 0.78 } },
    { id: 'window-nook-table', type: 'coffeeTable', x: 0.12, z: -2.65, p: { len: 0.80, wid: 0.55, undressed: true } },
    { id: 'window-nook-lamp', type: 'floorLamp', x: 2.16, z: -4.23, p: { d: 0.34 } },
    { id: 'window-nook-console', type: 'sideboard', x: 1.54, z: -4.62, p: { len: 1.37, d: 0.41 } },
    { id: 'window-nook-art', type: 'art', x: 1.54, z: -4.84, y: 2.02, p: { w: 0.72, h: 0.70 } },
    { id: 'window-nook-bench', type: 'bench', x: -0.48, z: -1.04, rot: -17, p: { len: 0.76, d: 0.39, procedural: true } },
    { id: 'window-nook-plant', type: 'plantPot', x: 0.91, z: -0.90, p: { d: 0.48, h: 2.20 } },
    { id: 'dining-flatweave', type: 'rug', x: 5.52, z: 1.06, p: { pattern: 'jute', len: 3.85, wid: 3.10 } },
    { id: 'dining-drinks-cart', type: 'barCart', x: 7.91, z: -0.83, rot: -90 },
    { id: 'dining-window-plant', type: 'plantPot', x: 7.94, z: 2.94, p: { d: 0.47, h: 1.45 } },
  ],
  aspen: [
    { id: 'fireside-flatweave', type: 'rug', x: -0.40, z: -3.44, p: { pattern: 'jute', len: 2.58, wid: 2.75 } },
    { id: 'fireside-reading-chair', type: 'armchair', x: -0.94, z: -4.35, rot: 42, p: { len: 0.74, depth: 0.79 } },
    { id: 'fireside-reading-chair-pair', type: 'armchair', x: 0.35, z: -3.15, rot: 104, p: { len: 0.74, depth: 0.79 } },
    { id: 'fireside-reading-table', type: 'sideTable', x: 0.12, z: -4.07 },
    { id: 'fireside-reading-lamp', type: 'floorLamp', x: -0.55, z: -5.45, p: { d: 0.35 } },
    { id: 'great-dining-rug', type: 'rug', x: -2.69, z: 0.92, p: { pattern: 'jute', len: 4.24, wid: 2.72 } },
    { id: 'deck-lounge', type: 'outdoorLoungeSet', level: 'main', x: 0.85, z: 10.46, rot: 180 },
    { id: 'deck-lounge-rug', type: 'outdoorRug', level: 'main', x: 0.85, z: 10.59, rot: 180 },
    { id: 'deck-dining-flatweave', type: 'outdoorRug', level: 'main', x: -3.52, z: 6.60, p: { len: 2.80, wid: 3.12 } },
    { id: 'deck-window-seat', type: 'gardenBench', level: 'main', x: 4.45, z: 4.67, rot: -90 },
    { id: 'west-terrace-dining', type: 'diningSet', level: 'lower', x: -13.02, z: 11.20, p: { outdoor: true } },
    { id: 'west-terrace-lounge', type: 'outdoorLoungeSet', level: 'lower', x: -7.94, z: 11.18, rot: 180 },
    { id: 'west-terrace-rug', type: 'outdoorRug', level: 'lower', x: -7.94, z: 11.29 },
    { id: 'west-terrace-planter', type: 'planterUrn', level: 'lower', x: -10.37, z: 12.05 },
  ],
  'modern-farmhouse': [
    { id: 'porch-dining-flatweave', type: 'outdoorRug', x: -7.08, z: 1.29, p: { len: 2.85, wid: 1.63 } },
    { id: 'dining-rug', type: 'rug', x: 0, z: -7.75, rot: 0, p: { pattern: 'jute', len: 4.15, wid: 3.05 } },
    { id: 'hearth-reading-rug', type: 'rug', x: -1.45, z: -2.25, p: { pattern: 'jute', len: 2.35, wid: 2.55 } },
    { id: 'hearth-reading-chair', type: 'armchair', x: -1.36, z: -3.02, rot: -27, p: { len: 0.72, depth: 0.77 } },
    { id: 'hearth-reading-chair-pair', type: 'armchair', x: -1.64, z: -1.50, rot: -155, p: { len: 0.72, depth: 0.77 } },
    { id: 'hearth-reading-table', type: 'sideTable', x: -2.05, z: -2.23 },
    { id: 'hearth-reading-lamp', type: 'floorLamp', x: -2.40, z: -1.68, p: { d: 0.36 } },
    { id: 'dining-serving-console', type: 'consoleTable', x: 2.97, z: -7.64, rot: -90, p: { len: 1.48 } },
    { id: 'dining-serving-plant', type: 'plantPot', x: 2.90, z: -9.45, p: { d: 0.50, h: 1.60 } },
  ],
}
