import type { HomeSpec } from '../model/spec'
import { hasLaInteriors, LA_DEFAULT_STYLE, LA_REBUILD_STYLES, laInteriorStyle, laStyledFurniture } from '../model/homes/laRebuildStyles'
import { RECIPE_PACKAGES, recipePackageId, recipesForHome, type RecipeId, type RecipePackage } from './recipePackages'
import { RECIPE_LAYOUTS } from './recipeLayouts'
import { stageRecipe } from './recipeStaging'
import { stageCirculation } from './circulationLayout'

const homes = new Map<string, HomeSpec>()
const packageSpecs = new WeakMap<HomeSpec, Map<string, HomeSpec>>()
const PRIVATE_RECIPES: Record<string, RecipeId> = import.meta.env.CUBY_PUBLIC === '1' ? {} : {
  [LA_DEFAULT_STYLE]: 'palisades-coastal', japandi: 'desert-modern', 'mid-century-modern': 'mountain-modern',
  coastal: 'palisades-coastal', 'warm-minimal-organic': 'california-modern',
}

export function hasInteriorPackages(home: HomeSpec): boolean {
  return homes.has(home.id) || hasLaInteriors(home)
}

function privatePackage(id: string): RecipePackage {
  const style = laInteriorStyle(id)
  const recipe = RECIPE_PACKAGES[PRIVATE_RECIPES[id] ?? 'palisades-coastal']
  const pieces = { ...recipe.pieces }
  // The two listing packages with coastal roots use different silhouettes and lighting.
  if (id === 'coastal') {
    pieces.sofa = 'se_sofa_curved_boucle'
    pieces.coffeeTable = 'tb_coffee_nesting_pair'
    pieces.rug = 'dc_rug_jute_9x12'
    pieces.floorLamp = 'dc_floor_arc'
  }
  if (id === LA_DEFAULT_STYLE) pieces.sofa = 'sofa_linen'
  return { ...recipe, ...style, id: recipe.id, pieces }
}

export function interiorPackages(home: HomeSpec) {
  return hasLaInteriors(home) ? LA_REBUILD_STYLES.map((style) => {
    const kit = privatePackage(style.id)
    return { id: style.id, palette: style.palette, materials: style.materials, description: style.description, details: style.id === LA_DEFAULT_STYLE
      ? 'A linen sofa, oval rattan table, striped flatweave and paper lantern soften the pale oak and stone.'
      : style.id === 'coastal' ? 'A curved sofa, nesting tables, undyed jute and a satin-brass arc lamp furnish the living room.'
        : kit.details }
  }) : recipesForHome(home.id).map((id) => ({ ...RECIPE_PACKAGES[id], id: recipePackageId(id) }))
}

export function canonicalInterior(home: HomeSpec, id: string): string {
  if (hasLaInteriors(home)) return laInteriorStyle(id).id
  if (!hasInteriorPackages(home)) return id
  const recipes = recipesForHome(home.id)
  if (recipes.some((recipe) => recipePackageId(recipe) === id)) return id
  const legacy: Record<string, RecipeId> = { walnut: 'mountain-modern', ash: 'palisades-coastal', 'clay-oak': 'desert-modern' }
  return recipePackageId(recipes.find((recipe) => recipe === legacy[id]) ?? recipes[0])
}

export function stagingKit(home: HomeSpec, id = home.finishes.interior): RecipePackage | undefined {
  if (hasLaInteriors(home)) return home.furniture?.some((item) => typeof item.p?.modelWidth === 'number')
    ? privatePackage(id) : undefined
  return id.startsWith('design-') ? RECIPE_PACKAGES[id.slice(7) as RecipeId] : undefined
}

export function packageSpec(home: HomeSpec, id: string): HomeSpec {
  if (!hasInteriorPackages(home)) return home
  const base = homes.get(home.id) ?? home
  const interior = canonicalInterior(home, id)
  let choices = packageSpecs.get(base)
  if (!choices) packageSpecs.set(base, choices = new Map())
  const cached = choices.get(interior)
  if (cached) return cached
  const listing = hasLaInteriors(home)
  const kit = listing ? privatePackage(interior) : stagingKit(home, interior)!
  // Keep the architectural inventory used for baked lighting. The staging plan
  // can adjust a piece by its existing ID or append a new one.
  const placements = [...(base.furniture ?? []), ...(RECIPE_LAYOUTS[base.id] ?? [])]
  const inventory = listing ? laStyledFurniture(interior) : [...new Map(placements.map((item) => [item.id, item])).values()]
  const furniture = stageRecipe(base, kit, stageCirculation(base.id, inventory))
  const staged = { ...base, furniture, finishes: { ...base.finishes, interior } }
  choices.set(interior, staged)
  return staged
}

export const hasRegisteredPackage = (home: HomeSpec) => homes.has(home.id)
export const authoredHome = (home: HomeSpec): HomeSpec => homes.get(home.id) ?? home

export function registerInteriorPackages(home: HomeSpec): HomeSpec {
  homes.set(home.id, home)
  return packageSpec(home, hasLaInteriors(home) ? home.finishes.interior : recipePackageId(recipesForHome(home.id)[0]))
}

/** Drop the rendered packages when the studio leaves a built-in home. */
export function releaseInteriorPackages(id: string): void {
  const home = homes.get(id)
  if (!home) return
  packageSpecs.delete(home)
  homes.delete(id)
}

export function withInteriorPackage(home: HomeSpec, id: string): HomeSpec {
  const interior = canonicalInterior(home, id)
  if (!hasInteriorPackages(home) || home.finishes.interior === interior) return home
  const staged = packageSpec(home, interior)
  const previous = new Map(packageSpec(home, home.finishes.interior).furniture?.map((item) => [item.id, item]))
  const next = new Map(staged.furniture?.map((item) => [item.id, item]))
  const furniture = home.furniture?.map((item) => {
    const replacement = next.get(item.id)
    next.delete(item.id)
    return replacement && JSON.stringify(item) === JSON.stringify(previous.get(item.id)) ? replacement : item
  }) ?? []
  for (const item of next.values()) if (!previous.has(item.id)) furniture.push(item)
  return { ...home, furniture, finishes: { ...home.finishes, interior } }
}
