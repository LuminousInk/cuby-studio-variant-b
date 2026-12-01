import { canonicalInterior, hasInteriorPackages, interiorPackages } from '../furniture/interiorPackages'
import type { Finishes, HomeSpec, SolarSpec } from './spec'
import type { ExteriorDesign } from './exterior'

export const UPGRADE_KEYS = ['flooring', 'kitchen', 'solar', 'landscaping', 'adu'] as const
export type UpgradeKey = (typeof UPGRADE_KEYS)[number]
export interface Upgrades {
  flooring?: 'honey' | 'smoked'
  kitchen?: 'natural' | 'dark'
  solar?: 'panels' | 'battery'
  landscaping?: 'garden'
  adu?: 'guest'
}

interface Package {
  id: string
  name: string
  description: string
  delta: number
  swatch?: string
}

export interface PackageGroup {
  key: 'interior' | UpgradeKey
  name: string
  options: Package[]
  selected: Package
}

export function hasStandardSolar(home: HomeSpec): boolean {
  return home.roofs.some((roof) => roof.solar)
}

export function showsSolar(home: HomeSpec, upgrade: Upgrades['solar']): boolean {
  return hasStandardSolar(home) || !!upgrade
}

/** Optional arrays use the existing roof builder and the largest suitable roof on each plan. */
export const OPTIONAL_SOLAR: Record<string, { roof: string; array: SolarSpec }> = {
  aspen: { roof: 'roof-great-e', array: { rows: 3, cols: 7, fromTop: 1 } },
  ...(import.meta.env.CUBY_PUBLIC === '1' ? {} : { 'la-rebuild': { roof: 'roof-main', array: { rows: 2, cols: 7, fromTop: 0.65 } } }),
}

export function packageGroups(home: HomeSpec, finishes: Finishes, upgrades: Upgrades): PackageGroup[] {
  const areaPrice = (rate: number) => Math.round(home.facts.sqft * rate / 50) * 50
  const styled = hasInteriorPackages(home)
  const interiorId = styled ? canonicalInterior(home, finishes.interior) : finishes.interior
  const interior = styled ? interiorPackages(home).map(({ id, palette, description }) => ({
    id, name: palette.label, description, delta: 0,
    swatch: `linear-gradient(135deg,${palette.wall} 0 33%,${palette.cabinetTint} 33% 66%,${palette.fabricAccent} 66%)`,
  })) : [
    { id: 'light-oak', name: 'Light Oak & Limestone', description: 'Warm white walls, pale oak and light stone.', delta: finishesCost('light-oak') },
    { id: 'walnut', name: 'Walnut & Travertine', description: 'Cream walls, rich walnut and warm travertine.', delta: finishesCost('walnut') },
    { id: 'ash', name: 'Ash & Slate', description: 'Soft grey walls, ash veneer and slate tones.', delta: finishesCost('ash') },
    { id: 'clay-oak', name: 'Clay & Light Oak', description: 'Warm clay walls, light oak cabinetry and marble counters.', delta: finishesCost('clay-oak') },
  ]

  function finishesCost(id: string): number {
    if (home.finishes.interior === id) return 0
    return areaPrice(id === 'walnut' ? 3.5 : 2.75)
  }

  const standardSolar = hasStandardSolar(home)
  const solarPrice = home.id === 'aspen' ? 21500 : 16500
  const solar = standardSolar
    ? [{ id: 'standard', name: 'Rooftop solar', description: 'The rooftop array shown on this plan.', delta: 0 }]
    : [
        { id: 'standard', name: 'Standard roof', description: 'The roof shown on this plan.', delta: 0 },
        { id: 'panels', name: 'Rooftop solar', description: 'Add a roof-mounted photovoltaic array.', delta: solarPrice },
      ]
  solar.push({
    id: 'battery', name: 'Solar + storage', delta: standardSolar ? 12500 : solarPrice + 12500,
    description: standardSolar ? 'Add battery backup to the standard array. Battery is estimate-only.' : 'Add rooftop solar and battery backup. Battery is estimate-only.',
  })

  function group(key: UpgradeKey, name: string, options: Package[]): PackageGroup {
    return { key, name, options, selected: options.find((option) => option.id === upgrades[key]) ?? options[0] }
  }

  const groups: PackageGroup[] = [
    { key: 'interior', name: styled ? 'Interior design' : 'Interior palette', options: interior, selected: interior.find((option) => option.id === interiorId) ?? interior[0] },
    group('flooring', 'Flooring', [
      { id: 'standard', name: 'Palette flooring', description: 'Wood flooring coordinated with your interior palette.', delta: 0, swatch: '#c3a786' },
      { id: 'honey', name: 'Honey oak', description: 'Golden oak in rooms specified with wood floors.', delta: areaPrice(5.25), swatch: '#b08452' },
      { id: 'smoked', name: 'Smoked oak', description: 'Deep brown oak in rooms specified with wood floors.', delta: areaPrice(6.5), swatch: '#6b5140' },
    ]),
    group('kitchen', 'Kitchen package', [
      { id: 'standard', name: 'Palette kitchen', description: 'Cabinets and worktops coordinated with your interior palette.', delta: 0, swatch: '#c9b8a4' },
      { id: 'natural', name: 'Oak & marble', description: 'Natural oak cabinetry, Calacatta worktops and a light stone backsplash.', delta: home.facts.sqft < 1200 ? 6250 : 9700, swatch: 'linear-gradient(135deg,#a78056 50%,#e8e1d9 50%)' },
      { id: 'dark', name: 'Walnut & dark stone', description: 'Warm walnut cabinetry, dark stone worktops and a matching backsplash.', delta: home.facts.sqft < 1200 ? 7450 : 11800, swatch: 'linear-gradient(135deg,#805235 50%,#414444 50%)' },
    ]),
  ]
  if (standardSolar || OPTIONAL_SOLAR[home.id]) groups.push(group('solar', 'Solar', solar))
  groups.push(group('landscaping', 'Landscaping', [
    { id: 'standard', name: 'Site planting', description: 'The trees and planting beds shown on this plan.', delta: 0 },
    { id: 'garden', name: 'Layered garden', description: 'Fill out the larger beds with drifts of ornamental grasses and low plantings.', delta: areaPrice(4) + 3500 },
  ]))
  if (home.id === 'aspen') groups.push(group('adu', 'Accessory dwelling (ADU)', [
    { id: 'standard', name: '526 sq ft guest house', description: 'The detached one-bedroom ADU shown on the Aspen plan.', delta: 0 },
    { id: 'guest', name: 'Guest-house fit-out', description: 'Add built-in storage, window coverings and a laundry package. Estimate-only.', delta: 18500 },
  ]))
  return groups
}

export function validUpgrade<K extends UpgradeKey>(home: HomeSpec, key: K, value: string): value is NonNullable<Upgrades[K]> {
  switch (key) {
    case 'flooring': return value === 'honey' || value === 'smoked'
    case 'kitchen': return value === 'natural' || value === 'dark'
    case 'solar': return (hasStandardSolar(home) || !!OPTIONAL_SOLAR[home.id]) &&
      (value === 'battery' || (value === 'panels' && !hasStandardSolar(home)))
    case 'landscaping': return value === 'garden'
    case 'adu': return home.id === 'aspen' && value === 'guest'
  }
}

const BASE_RATES: Record<string, number> = {
  aspen: 485, 'woodland-modern': 385, ...(import.meta.env.CUBY_PUBLIC === '1' ? {} : { 'la-rebuild': 405 }),
}

export function baseEstimate(home: HomeSpec): { price: number; basis: string } {
  const listed = home.facts.price?.match(/^(?:from\s+)?(?:USD\s*)?\$?\s*(\d[\d,]*(?:\.\d+)?)\s*(k|m)?(?:\s*USD)?$/i)
  if (listed) {
    const scale = listed[2]?.toLowerCase()
    return { price: Number(listed[1].replaceAll(',', '')) * (scale === 'm' ? 1e6 : scale === 'k' ? 1e3 : 1), basis: 'Based on the plan’s listed starting price' }
  }
  const rate = BASE_RATES[home.id] ?? 360
  return { price: home.facts.sqft * rate, basis: `${home.facts.sqft.toLocaleString('en-US')} sq ft × $${rate}/sq ft` }
}

export function hasPreviewChanges(home: HomeSpec, finishes: Finishes, upgrades: Upgrades, exterior?: ExteriorDesign): boolean {
  return !!(exterior?.primary || exterior?.secondary || Object.keys(exterior?.walls ?? {}).length) ||
    (Object.keys(home.finishes) as (keyof Finishes)[]).some((key) => finishes[key] !== home.finishes[key]) ||
    !!(upgrades.flooring || upgrades.kitchen || upgrades.landscaping) ||
    showsSolar(home, upgrades.solar) !== hasStandardSolar(home)
}
