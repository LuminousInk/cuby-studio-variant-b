import { packedAsset, packedDimensions } from '../furniture/assetCatalog'

// approximate plan footprints (width x depth in metres, before rotation) for drawing furniture in the plan editor
export const FOOTPRINTS: Record<string, [number, number]> = {
  sofa: [2.4, 0.98], armchair: [0.85, 0.85], coffeeTable: [1.25, 0.7], rug: [2.8, 2.0], mediaConsole: [2.0, 0.42], floorLamp: [0.4, 0.4], tableLamp: [0.3, 0.3],
  fireplace: [2.4, 0.35], shelving: [1.6, 0.35], kitchenRun: [3.6, 0.64], fridge: [0.92, 0.64], island: [2.6, 1.05], barStool: [0.42, 0.42], diningSet: [3.4, 2.15],
  diningTable: [2.2, 0.95], diningChair: [0.5, 0.52], pendant: [0.4, 0.4], bed: [1.76, 2.2], nightstand: [0.5, 0.4], dresser: [1.5, 0.48], bench: [1.3, 0.42],
  desk: [1.3, 0.6], wardrobe: [2.4, 0.62], vanity: [1.2, 0.52], toilet: [0.38, 0.7], tub: [1.7, 0.8], shower: [1.2, 0.9], outdoorSofa: [2.1, 0.86],
  outdoorChair: [0.86, 0.86], outdoorCoffeeTable: [1.1, 0.6], planterUrn: [0.5, 0.5], lowPlanter: [0.6, 0.6], plantPot: [0.5, 0.5], art: [1.2, 0.04],
  curtain: [2.4, 0.1], vase: [0.25, 0.25], 'model:aircon': [0.9, 0.35], 'model:lounge_chair': [0.85, 0.9],
}

/** footprint honouring size params (len/wid/w/d/size) */
export function footprintOf(type: string, p: Record<string, unknown> = {}): [number, number] {
  const model = packedAsset(type, p.model)
  if (model) {
    const [w, d] = packedDimensions(model, p)
    return [w, d]
  }
  const base = FOOTPRINTS[type] ?? [0.6, 0.6]
  let [w, d] = base
  if (typeof p.len === 'number') w = p.len as number
  if (typeof p.wid === 'number') d = p.wid as number
  if (typeof p.w === 'number') w = p.w as number
  if (typeof p.d === 'number') d = p.d as number
  if (type === 'bed') { const s = p.size; if (s === 'king') w = 2.09; if (s === 'twin') w = 1.15 }
  if (type === 'diningSet') { w = ((p.len as number) ?? 2.2) + 1.2; d = ((p.wid as number) ?? 0.95) + 1.2 }
  return [w, d]
}
