import type { InteriorPalette } from '../engine/finishTypes'
import california from './recipes/california-modern.json' with { type: 'json' }
import mountain from './recipes/mountain-modern.json' with { type: 'json' }
import desert from './recipes/desert-modern.json' with { type: 'json' }
import farmhouse from './recipes/modern-farmhouse.json' with { type: 'json' }
import coastal from './recipes/palisades-coastal.json' with { type: 'json' }

export const RECIPES = {
  'california-modern': california,
  'mountain-modern': mountain,
  'desert-modern': desert,
  'modern-farmhouse': farmhouse,
  'palisades-coastal': coastal,
} as const

export type RecipeId = keyof typeof RECIPES
export interface RecipeRoom {
  pieces: readonly { type: string; size_cm: readonly number[]; finish: string; placement: string }[]
  rules: readonly string[]
  art: readonly string[]
}

export interface RecipePackage {
  id: RecipeId
  palette: InteriorPalette
  materials: string[]
  description: string
  details: string
  pieces: Record<string, string>
  pendant: string
  temperature: number
  styling: number
}

const schemes = {
  'california-modern': {
    label: 'California Modern', wall: 0, ceiling: 1, trim: '#eeece8', floor: 2, fabric: 3, accent: 4, metal: 6,
    cabinet: 'white_oak_veneer', cabinetTint: '#dfc49d', counter: 'travertine', counterTint: '#f0e7d5',
    tile: 'glazed_tile', tileTint: '#f5eee2', rug: '#d8cbb6',
    surface: { upholsterySheen: 0.28, leatherClearcoat: 0.22, woodRoughness: 0.55, plasterNormal: 0.31 },
    materials: ['Chalk plaster', 'Honeyed oak', 'White oak', 'Honed travertine'],
    description: 'Chalk walls, honeyed oak flooring, white oak cabinetry and honed travertine.',
    details: 'A flat-woven rug, warm brass lamps and restrained ceramics frame the seating group.',
    pendant: 'cone', temperature: 2700, styling: 0,
    pieces: {
      sideTable: 'tb_side_marble_bronze', sideboard: 'tb_sideboard_walnut_slats', consoleTable: 'tb_console_steel_oak',
      barCart: 'tb_bar_cart_brass', outdoorDining: 'od_teak_dining_four',
      gardenBench: 'od_modern_garden_bench', outdoorLoungeSet: 'od_rope_conversation_set', outdoorRug: 'od_woven_terrace_rug',
      sofa: 'se_sofa_deep_linen', armchair: 'se_chair_boucle_swivel', coffeeTable: 'tb_coffee_travertine',
      rug: 'dc_rug_flat_8x10', art: 'dc_art_earth', curtain: 'dc_curtain_flax', floorLamp: 'dc_floor_tripod',
      tableLamp: 'dc_table_ceramic', plantPot: 'dc_olive_plant', vase: 'dc_ceramic_vase_02',
      bed: 'bb_oak_platform_queen', nightstand: 'tb_nightstand_oak_taper', dresser: 'tb_dresser_light_wood',
      diningTable: 'tb_dining_oak_taper', diningChair: 'se_dining_padded_oak', barStool: 'se_stool_counter_leather',
      outdoorSofa: 'od_teak_sand_sofa', outdoorChair: 'od_timber_lounge_chair',
    },
  },
  'mountain-modern': {
    label: 'Mountain Modern', wall: 1, ceiling: 1, floor: 2, fabric: 3, accent: 4, metal: 6,
    cabinet: 'walnut_veneer', cabinetTint: '#a88b72', counter: 'concrete', counterTint: '#555451',
    tile: 'travertine_warm', tileTint: '#c6af93', rug: '#d5c5a7',
    surface: { upholsterySheen: 0.21, leatherClearcoat: 0.29, woodRoughness: 0.6, plasterNormal: 0.39 },
    materials: ['Warm limewash', 'Reclaimed oak tones', 'Walnut', 'Charcoal stone'],
    description: 'Warm limewash, reclaimed-oak tones, walnut cabinetry and charcoal worktops.',
    details: 'A walnut inlay table, ivory pile rug and blackened task lamp give the living room a heavier, warmer finish.',
    pendant: 'dome', temperature: 2600, styling: 2,
    pieces: {
      sideTable: 'tb_side_marble_bronze', sideboard: 'tb_sideboard_walnut_slats', consoleTable: 'tb_console_walnut_rail',
      barCart: 'tb_bar_cart_brass', outdoorDining: 'od_metal_dining_four',
      gardenBench: 'od_modern_garden_bench', outdoorLoungeSet: 'od_rope_conversation_set', outdoorRug: 'od_woven_terrace_rug',
      sofa: 'se_sofa_saddle_leather', armchair: 'se_chair_olive_oak', coffeeTable: 'tb_coffee_walnut_inlay',
      rug: 'dc_rug_shag_8x10', art: 'dc_art_ridge', curtain: 'dc_curtain_flax', floorLamp: 'dc_floor_tubular',
      tableLamp: 'dc_table_brass', plantPot: 'dc_snake_plant', vase: 'dc_ceramic_vase_04',
      bed: 'bb_walnut_king', nightstand: 'tb_nightstand_walnut_open', dresser: 'tb_dresser_smoked_wood',
      diningTable: 'tb_dining_stone_pedestal', diningChair: 'se_dining_sculpted_oak', barStool: 'se_stool_counter_leather',
      outdoorSofa: 'od_wool_lounge_sofa', outdoorChair: 'od_timber_lounge_chair',
    },
  },
  'desert-modern': {
    label: 'Desert Modern', wall: 0, ceiling: 1, floor: 2, fabric: 3, accent: 4, metal: 6,
    cabinet: 'white_oak_veneer', cabinetTint: '#d5b38a', counter: 'travertine_warm', counterTint: '#f5e5cd',
    tile: 'travertine_warm', tileTint: '#e2c09c', rug: '#c6ae91',
    surface: { upholsterySheen: 0.19, leatherClearcoat: 0.17, woodRoughness: 0.62, plasterNormal: 0.36 },
    materials: ['Adobe-toned plaster', 'Sun-bleached oak', 'Natural oak', 'Warm travertine'],
    description: 'Adobe-toned walls, sun-bleached oak, natural oak cabinetry and warm travertine.',
    details: 'A low oak platform table, oat flatweave, paper lantern and desert botanicals keep the living room grounded.',
    pendant: 'bell', temperature: 2700, styling: 1,
    pieces: {
      sideTable: 'tb_side_marble_bronze', sideboard: 'tb_sideboard_cane_ebonized', consoleTable: 'tb_console_steel_oak',
      barCart: 'tb_bar_cart_brass', outdoorDining: 'od_metal_dining_four',
      gardenBench: 'od_modern_garden_bench', outdoorLoungeSet: 'od_rope_conversation_set', outdoorRug: 'od_desert_flatweave',
      sofa: 'se_sofa_compact', armchair: 'se_chair_boucle_swivel', coffeeTable: 'tb_coffee_oak_platform',
      rug: 'dc_rug_flat_9x12', art: 'dc_art_mesa', curtain: 'dc_curtain_flax', floorLamp: 'dc_floor_paper',
      tableLamp: 'dc_table_brass', plantPot: 'dc_snake_parson', vase: 'dc_ceramic_vase_02',
      bed: 'bb_sand_upholstered_queen', nightstand: 'tb_nightstand_oak_taper', dresser: 'tb_dresser_light_wood',
      diningTable: 'tb_dining_oak_round', diningChair: 'se_dining_sculpted_oak', barStool: 'se_stool_ocher_counter',
      outdoorSofa: 'od_teak_sand_sofa', outdoorChair: 'od_weathered_adirondack',
    },
  },
  'modern-farmhouse': {
    label: 'Modern Farmhouse', wall: 0, ceiling: 0, trim: '#f0ede6', floor: 2, fabric: 1, accent: 3, metal: 5,
    cabinet: null, cabinetTint: '#879071', counter: 'marble', counterTint: '#f4f0e6',
    tile: 'glazed_tile', tileTint: '#eee8dc', rug: '#bea58b',
    surface: { upholsterySheen: 0.26, leatherClearcoat: 0.19, woodRoughness: 0.62, plasterNormal: 0.29 },
    materials: ['Warm white', 'White oak', 'Sage paint', 'Pale marble'],
    description: 'Warm white walls, white oak flooring, sage-painted cabinetry and pale marble.',
    details: 'A turned-wood table, clay medallion rug and linen-shaded tripod lamp add texture to the seating group.',
    pendant: 'bell', temperature: 2650, styling: 3,
    pieces: {
      sideTable: 'tb_side_open_oak', sideboard: 'tb_sideboard_walnut_slats', consoleTable: 'tb_console_walnut_rail',
      barCart: 'tb_bar_cart_brass', outdoorDining: 'od_farmhouse_picnic',
      gardenBench: 'od_modern_garden_bench', outdoorLoungeSet: 'od_rope_conversation_set', outdoorRug: 'od_woven_terrace_rug',
      sofa: 'se_sectional_chaise', armchair: 'se_chair_olive_oak', coffeeTable: 'tb_coffee_turned_wood',
      rug: 'dc_rug_persian_8x10', art: 'dc_art_field', curtain: 'dc_curtain_flax', floorLamp: 'dc_floor_tripod',
      tableLamp: 'dc_table_ceramic', plantPot: 'dc_pampas_plant', vase: 'dc_antique_ceramic_vase_01',
      bed: 'bb_oak_platform_queen', nightstand: 'tb_nightstand_oak_taper', dresser: 'tb_chest_brass_pulls',
      diningTable: 'tb_dining_round_pedestal', diningChair: 'se_dining_padded_oak', barStool: 'se_stool_ocher_counter',
      outdoorSofa: 'od_painted_settee', outdoorChair: 'od_weathered_adirondack',
    },
  },
  'palisades-coastal': {
    label: 'Palisades Coastal', wall: 0, ceiling: 1, trim: '#efede9', floor: 2, fabric: 3, accent: 4, metal: 6,
    cabinet: 'white_oak_veneer', cabinetTint: '#f1dfc2', counter: 'travertine', counterTint: '#fbf6e9',
    tile: 'glazed_tile', tileTint: '#e4e9e3', rug: '#d5cec1',
    surface: { upholsterySheen: 0.31, leatherClearcoat: 0.15, woodRoughness: 0.61, plasterNormal: 0.3 },
    materials: ['Ivory limewash', 'Whitewashed oak', 'Pale oak', 'Light honed stone'],
    description: 'Ivory limewash, whitewashed oak flooring, pale oak cabinetry and light honed stone.',
    details: 'A rattan oval table, fog-striped rug, ivory sheers and soft paper lighting reflect the coastal palette.',
    pendant: 'globe', temperature: 2750, styling: 1,
    pieces: {
      sideTable: 'tb_side_open_oak', sideboard: 'tb_sideboard_cane_ebonized', consoleTable: 'tb_console_steel_oak',
      barCart: 'tb_bar_cart_brass', outdoorDining: 'od_teak_dining_four',
      gardenBench: 'od_modern_garden_bench', outdoorLoungeSet: 'od_rope_conversation_set', outdoorRug: 'od_woven_terrace_rug',
      sofa: 'se_sofa_curved_boucle', armchair: 'se_chair_linen_sling', coffeeTable: 'tb_coffee_rattan_oval',
      rug: 'dc_rug_stripe_9x12', art: 'dc_art_tide', curtain: 'dc_curtain_sheer', floorLamp: 'dc_floor_paper',
      tableLamp: 'dc_table_rattan', plantPot: 'dc_fiddle_plant', vase: 'dc_ceramic_vase_02',
      bed: 'bb_coastal_linen_king', nightstand: 'tb_nightstand_oak_taper', dresser: 'tb_dresser_light_wood',
      diningTable: 'tb_dining_oak_taper', diningChair: 'se_dining_wishbone', barStool: 'se_stool_woven_bar',
      outdoorSofa: 'od_teak_sand_sofa', outdoorChair: 'od_weathered_adirondack',
    },
  },
} as const

export const RECIPE_IDS = Object.keys(RECIPES) as RecipeId[]
export const recipePackageId = (id: RecipeId) => `design-${id}`
export const RECIPE_PACKAGE_IDS = RECIPE_IDS.map(recipePackageId)
export function recipePalette(id: string): InteriorPalette | undefined {
  return id.startsWith('design-') ? RECIPE_PACKAGES[id.slice(7) as RecipeId]?.palette : undefined
}
export const RECIPE_PACKAGES = Object.fromEntries(RECIPE_IDS.map((id): [RecipeId, RecipePackage] => {
  const scheme = schemes[id]
  const color = (index: number) => RECIPES[id].palette[index].hex
  return [id, {
    id,
    palette: {
      label: scheme.label, floor: 'light_oak_floor', floorAlbedo: { color: color(scheme.floor), tile: 1.6, grain: 0.92, roughness: 0.67 },
      wall: color(scheme.wall), trim: 'trim' in scheme ? scheme.trim : color(scheme.ceiling), ceiling: color(scheme.ceiling), cabinet: scheme.cabinet, cabinetTint: scheme.cabinetTint,
      counter: scheme.counter, counterTint: scheme.counterTint, tile: scheme.tile, tileTint: scheme.tileTint,
      fabric: color(scheme.fabric), fabricAccent: color(scheme.accent), metal: color(scheme.metal), rug: scheme.rug,
      linen: color(scheme.fabric), surface: scheme.surface,
    },
    materials: [...scheme.materials], description: scheme.description, details: scheme.details, pieces: scheme.pieces,
    pendant: scheme.pendant, temperature: scheme.temperature, styling: scheme.styling,
  }]
})) as Record<RecipeId, RecipePackage>

const HOME_RECIPES: Record<string, readonly RecipeId[]> = {
  'woodland-modern': ['california-modern', 'mountain-modern', 'palisades-coastal'],
  aspen: ['mountain-modern', 'california-modern', 'modern-farmhouse'],
  'desert-694': ['desert-modern', 'mountain-modern', 'palisades-coastal'],
  'desert-1118': ['desert-modern', 'california-modern', 'modern-farmhouse'],
  'modern-farmhouse': ['modern-farmhouse', 'mountain-modern', 'california-modern'],
}

export function recipesForHome(id: string): readonly RecipeId[] {
  return HOME_RECIPES[id] ?? HOME_RECIPES['woodland-modern']
}
