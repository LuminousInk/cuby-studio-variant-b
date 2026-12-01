import type { ExteriorDesign } from './exterior'
import type { HomeOption, HomeSpec } from './spec'

export type HomeOptions = Record<string, string>
export const EMPTY_OPTIONS: HomeOptions = {}

export function homeOptions(home: HomeSpec, value: unknown): HomeOptions {
  if (!home.variants || !value || typeof value !== 'object') return EMPTY_OPTIONS
  const options: HomeOptions = {}
  for (const { id, choices } of home.variants) {
    const selected = (value as HomeOptions)[id]
    if (choices.slice(1).some((choice) => choice.id === selected)) options[id] = selected
  }
  return Object.keys(options).length ? options : EMPTY_OPTIONS
}

const chosen = (home: HomeSpec, options: HomeOptions) =>
  (home.variants ?? []).flatMap(({ id, choices }) => choices.filter((choice) => choice.id === options[id]))

export function optionsExterior(home: HomeSpec, options: HomeOptions, exterior: ExteriorDesign): ExteriorDesign {
  const siding = chosen(home, options).find(({ siding }) => siding)?.siding
  return siding ? { ...exterior, [siding.slot]: siding.finish } : exterior
}

const fixtures = new Set(['kitchenRun', 'island', 'fridge', 'barStool', 'vanity', 'toilet', 'shower', 'bath',
  'bathtub', 'fireplace', 'pendant', 'rail', 'closetBuiltIn'])

export function withOptions(home: HomeSpec, options: HomeOptions, previous?: HomeSpec | null): HomeSpec {
  const selections = chosen(home, options)
  if (!selections.length) return home
  const roofChanges = Object.assign({}, ...selections.map(({ roofs }) => roofs))
  const roofs = Object.keys(roofChanges).length ? home.roofs.map((roof, i) => {
    const change = roofChanges[roof.id]
    if (!change) return roof
    const last = previous?.roofs[i]
    const patched = { ...roof, ...change }
    return last && Object.keys({ ...last, ...patched }).every((key) =>
      last[key as keyof typeof last] === patched[key as keyof typeof patched]) ? last : patched
  }) : home.roofs
  const hidden = new Set(selections.flatMap(({ hideFurniture }) => hideFurniture ?? []))
  const unfurnished = selections.some((choice) => choice.unfurnished)
  const furniture = hidden.size || unfurnished ? home.furniture?.filter(({ id, type }) =>
    !hidden.has(id) && (!unfurnished || fixtures.has(type))) : home.furniture
  const same = <T,>(a: T[] | undefined, b: T[] | undefined) => !!a && !!b && a.length === b.length && a.every((item, i) => item === b[i])
  const shell = same(roofs, previous?.roofs) ? previous!.roofs : roofs
  const contents = same(furniture, previous?.furniture) ? previous!.furniture : furniture
  return shell === home.roofs && contents === home.furniture ? home : { ...home, roofs: shell, furniture: contents }
}

export function standardVariants(
  siding: { label: string; slot: 'primary' | 'secondary'; finish: string },
  roof: { standard: string; alternate: string; changes: NonNullable<HomeOption['choices'][number]['roofs']> },
  kitchen: string[],
): HomeOption[] {
  return [
    { id: 'siding', label: 'Siding', choices: [
      { id: 'standard', label: 'Original finish' }, { id: 'alternate', label: siding.label, siding },
    ] },
    { id: 'roof', label: 'Roof style', choices: [
      { id: 'standard', label: roof.standard }, { id: 'alternate', label: roof.alternate, roofs: roof.changes },
    ] },
    { id: 'kitchen', label: 'Kitchen layout', choices: [
      { id: 'standard', label: 'With island' }, { id: 'open', label: 'Open galley', hideFurniture: kitchen },
    ] },
    { id: 'furniture', label: 'Furniture set', choices: [
      { id: 'standard', label: 'Furnished' }, { id: 'empty', label: 'Unfurnished', unfurnished: true },
    ] },
  ]
}
