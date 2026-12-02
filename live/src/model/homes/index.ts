import type { HomeSpec } from '../spec'
import { registerInteriorPackages } from '../../furniture/interiorPackages'
import { getOverride, isCustomHome } from './overrides'

export type HomeCard = Pick<HomeSpec, 'id' | 'name' | 'collection'> & {
  facts: Pick<HomeSpec['facts'], 'beds' | 'baths' | 'sqft'>
}

const collection = 'Pacific Palisades'
const card = (id: string, name: string, beds: number, baths: number, sqft: number): HomeCard =>
  ({ id, name, collection, facts: { beds, baths, sqft } })

const entries = [
  { card: card('woodland-modern', 'Canyon Modern', 3, 2, 2110), load: () => import('./woodland').then(({ woodland }) => woodland) },
  { card: card('aspen', 'Aspen', 6, 5.5, 4375), load: () => import('./aspen').then(({ aspen }) => aspen) },
  { card: card('modern-farmhouse', 'Modern Farmhouse', 4, 2, 2140), load: () => import('./modernFarmhouse').then(({ modernFarmhouse }) => modernFarmhouse) },
  ...(import.meta.env.CUBY_PUBLIC === '1' ? [] : [
    { card: card('la-rebuild', 'LA Rebuild', 2, 1, 950), load: () => import('./laRebuild').then(({ laRebuild }) => laRebuild) },
  ]),
  { card: card('desert-694', 'Palisades 694', 1, 1, 694), load: () => import('./desertOne').then(({ desertOne }) => desertOne) },
  { card: card('desert-1118', 'Palisades 1118', 3, 2, 1118), load: () => import('./desertThree').then(({ desertThree }) => desertThree) },
]

export const HOME_ORDER = entries.map(({ card }) => card)
export const DEFAULT_HOME = HOME_ORDER[0].id

export async function loadAuthoredHome(id: string): Promise<HomeSpec> {
  if (isCustomHome(id)) {
    const saved = getOverride(id)
    if (saved?.id === id && saved.levels?.length && saved.views?.length) return saved
  }
  const entry = entries.find(({ card }) => card.id === id) ?? entries[0]
  return entry.load()
}

export function stageHome(spec: HomeSpec): HomeSpec {
  return isCustomHome(spec.id) ? spec : registerInteriorPackages(spec)
}

/** Warm only the next card's module. Staging and scene assets wait for selection. */
export function preloadNextHome(id: string): void {
  const index = entries.findIndex(({ card }) => card.id === id)
  if (index >= 0) void entries[(index + 1) % entries.length].load().catch(() => {})
}
