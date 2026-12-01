export type TexKey =
  | 'cedar' | 'oak_floor' | 'light_oak_floor' | 'walnut_veneer' | 'white_oak_veneer' | 'ash_veneer' | 'deck'
  | 'cedar_siding' | 'board_siding' | 'stucco_exterior' | 'stone_veneer' | 'board_concrete'
  | 'pebbles' | 'river_pebbles' | 'forest_ground' | 'mud_leaves' | 'stone_path' | 'concrete' | 'plaster'
  | 'travertine' | 'travertine_warm' | 'marble' | 'glazed_tile' | 'fabric_weave' | 'linen' | 'jute' | 'grass' | 'leather' | 'boucle_detail'
  | 'wool_weave' | 'saddle_leather' | 'cotton_percale'
  | 'desert_ground' | 'sandy_gravel' | 'gravel_light' | 'bark'

export interface InteriorPalette {
  label: string
  floor: TexKey
  floorTint?: string
  floorAlbedo?: { color: string; tile: number; grain: number; roughness: number }
  wall: string
  trim?: string
  ceiling: string
  cabinet: TexKey | null
  cabinetTint: string
  counter: TexKey
  counterTint: string
  tile: TexKey
  tileTint: string
  fabric: string
  fabricAccent: string
  metal: string
  rug: string
  leather?: string
  surface?: {
    upholsterySheen: number
    leatherClearcoat: number
    woodRoughness: number
    plasterNormal: number
  }
  wood?: { tex: TexKey; tint: string; albedo?: string }
  linen?: string
  ceramic?: string
  lampShade?: string
}
