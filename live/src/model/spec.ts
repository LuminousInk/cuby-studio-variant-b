// Cuby Live — home specification.
// One JSON-friendly description drives the 3D builder, the walk/plan views and the editor.
// Units: metres. Plan coordinates are (x, z): +x = right/east, +z = toward the street/front (south).
// Heights (y) are absolute above the ground datum (y = 0 = finished grade at the house).

export type V2 = [number, number]
export type V3 = [number, number, number]

export type CladdingZone = 'siding' | 'metal' | 'stucco' | 'stone' | 'panel' | 'board' | 'batten' | 'concrete'
export type FloorZone = 'wood' | 'tile' | 'stone' | 'concrete' | 'carpet' | 'deck'
export type FrameColor = 'black' | 'bronze' | 'white' | 'wood'

export interface HomeFacts {
  beds: number
  baths: number
  sqft: number
  width: string // e.g. "41'"
  depth: string
  stories: number
  extra?: string[] // "Covered porch 234 SF", "2-car garage" ...
  price?: string
}

export interface OpeningSpec {
  id: string
  kind: 'window' | 'door' | 'slider' | 'garage' | 'opening' | 'pivot'
  /** distance from corner `a` of the wall to the opening centre, metres */
  at: number
  width: number
  /** bottom of the opening above the level floor (0 for doors) */
  sill: number
  /** top of the opening above the level floor */
  head: number
  /** vertical divisions (window/slider panels) */
  panes?: number
  /** horizontal transom bar at this height above sill */
  transom?: number
  frame?: FrameColor
  /** door leaf swing for kind 'door': which side it opens to (relative to a->b, 'left'|'right') */
  swing?: 'in' | 'out'
  /** End of the opening measured from the wall's a to b corners. Defaults to start. */
  hinge?: 'start' | 'end'
  /** Use an interior door assembly beneath exterior cladding on a shared wall. */
  interior?: boolean
  /** add a small canopy above (doors) */
  canopy?: boolean
  /** full-height glazed leaf for exterior doors */
  glazed?: boolean
  /** use the entry-door material on solid garage panels */
  garagePanels?: 'door'
}

export interface WallSpec {
  id: string
  a: string
  b: string
  /** exterior walls default 0.32, interior 0.12 */
  thickness?: number
  /** which side (looking from a to b) faces outside; omitted = interior partition */
  outside?: 'left' | 'right'
  /** Infer the exterior side when the drawing's enclosed rooms change. */
  autoOutside?: boolean
  cladding?: CladdingZone
  /** absolute height where the outside face switches from interior finish (below) to cladding (above) */
  claddingFrom?: number
  /** explicit top height (absolute). Exterior walls otherwise follow the roofs above them. */
  top?: number
  /** End height when an explicitly topped wall slopes from a to b. */
  topEnd?: number
  openings?: OpeningSpec[]
  /** hide the wall in plan/dollhouse cut (half walls, railings) */
  low?: boolean
}

export type RoomKind = 'living' | 'kitchen' | 'dining' | 'bed' | 'bath' | 'hall' | 'closet' | 'garage' | 'office' | 'laundry' | 'gym' | 'entry'

export interface RoomSpec {
  id: string
  name: string
  kind: RoomKind
  /** corner ids, counter-clockwise or clockwise */
  poly: string[]
  /** The editor updates this outline from enclosing walls. */
  autoFromWalls?: boolean
  floor?: FloorZone
  floorVisible?: boolean
  /** 'flat' (default, level ceiling) or 'vault' (follows the roof underside) */
  /** An open ceiling leaves a stairwell or other two-story space unobstructed. */
  ceiling?: 'flat' | 'vault' | 'open'
  /** override flat ceiling height above the level floor */
  ceilingHeight?: number
  /** Optional exposed timber finish beneath the roof. */
  ceilingFinish?: 'wood'
  /** accent wall colour for bedrooms etc. (hex) */
  accent?: string
}

export interface StairSpec {
  id: string
  /** bottom of the run (plan) and the direction it climbs toward */
  from: V2
  to: V2
  width: number
  /** railing on the 'left' / 'right' side looking up the stair, or both */
  rail?: 'left' | 'right' | 'both' | 'none'
}

/** An authored plan dimension between two model coordinates, with a signed offset in metres. */
export interface PlanDimension {
  a: V2
  b: V2
  offset: number
  text?: string
}

export interface LevelSpec {
  id: string
  name: string
  /** finished floor height (absolute) */
  elevation: number
  /** default ceiling height above the floor */
  ceiling: number
  floorThickness?: number
  /** Keep authored thickness transitions on collinear walls. */
  preserveWallThickness?: boolean
  corners: Record<string, V2>
  walls: WallSpec[]
  rooms: RoomSpec[]
  /** Steel columns within the wall assembly, from floor to the roof underside. */
  columns?: { at: V2; size: number }[]
  /** Detect enclosed rooms when editing the wall graph of this drawing. */
  autoRooms?: boolean
  /** stairs from this level up to the next level */
  stairs?: StairSpec[]
  dimensions?: PlanDimension[]
}

export interface RoofSpec {
  id: string
  kind: 'shed' | 'gable' | 'flat'
  /** plan rectangle of the BUILDING the roof covers (no overhang): centre x,z, local width and depth */
  x: number
  z: number
  w: number
  d: number
  /** yaw in degrees about the rectangle centre (same convention as furniture) */
  rot?: number
  /** absolute height of the roof underside at the low edge (shed) / eaves (gable) / everywhere (flat) */
  eave: number
  /** absolute height of the roof underside at the high edge (shed) / ridge (gable) */
  ridge: number
  /** shed: side the roof slopes DOWN toward. gable: 'ns' ridge runs along z, 'ew' along x */
  dir: 'n' | 's' | 'e' | 'w' | 'ns' | 'ew'
  /** gable only: ridge position across the span, 0..1 (default 0.5) */
  ridgeAt?: number
  overhang: { n: number; s: number; e: number; w: number }
  /** roof build-up thickness (structure + insulation) */
  thickness?: number
  /** fascia depth exposed at the edges */
  fascia?: number
  /** Finish for a flat roof. Unspecified flat roofs use a welded membrane. */
  flatSurface?: 'membrane' | 'gravel'
  soffit?: 'wood' | 'dark' | 'white'
  solar?: SolarSpec
  /** open-sided cover (porch) - no walls under it, posts carry it */
  posts?: V2[]
  postSize?: number
  gutters?: boolean
}

export interface SolarSpec {
  /** panel rows (down the slope) and columns (across) */
  rows: number
  cols: number
  /** offset of the array from the high edge (shed) along the slope, metres */
  fromTop?: number
  /** horizontal offset of the array centre along the roof width */
  shift?: number
}

export interface PlatformSpec {
  id: string
  /** level served by this surface, to disambiguate stacked outdoor floors */
  level?: string
  /** plan polygon */
  poly: V2[]
  /** absolute top height */
  top: number
  material: 'deck' | 'concrete' | 'stone' | 'pavers'
  deckFinish?: 'ipe'
  /** structural depth below the platform top, for raised platforms with exposed undersides */
  thickness?: number
  /** stairs leaving the platform */
  stairs?: { from: V2; to: V2; width: number; railing?: boolean | 'both' }[]
  /** edges with a railing, as index of the poly edge (i -> i+1) */
  railings?: number[]
  railingStyle?: 'horizontal' | 'vertical' | 'cable' | 'glass'
  skirt?: 'concrete' | 'deck' | 'stone'
}

export interface ImportedObj {
  source: string
  materials: { source: string; images: Record<string, { mime: string; base64: string }> }[]
}

export interface FurnitureItem {
  id: string
  /** catalog key, see furniture/catalog.ts */
  type: string
  x: number
  z: number
  /** absolute base height; defaults to the level/platform under it. 'ceiling' hangs from the ceiling above */
  y?: number | 'ceiling'
  /** rotation about Y, degrees (0 = facing +z / the front) */
  rot?: number
  level?: string
  /** generator parameters (width, length, variant...) */
  p?: Record<string, number | string | boolean>
  /** Dimensions and assets brought in by a floor plan import, with the origin at the base centre. */
  imported?: {
    name: string
    size: V3
    mesh?: ImportedObj
    rotation?: number[]
    mirrored?: boolean
    color?: string
  }
}

export interface LightSpec {
  id: string
  kind: 'sconce' | 'downlight' | 'pendant' | 'lamp' | 'strip'
  pos: V3
  rot?: number
  color?: string
  intensity?: number
  interior?: boolean
}

export interface ViewSpec {
  id: string
  name: string
  mode: 'orbit' | 'walk' | 'plan'
  pos: V3
  target: V3
  fov?: number
  /** Normalized vertical shift of the frame center. Positive values frame more floor. */
  lensShift?: number
  /** Walk camera height above the floor at an authored station, in metres. */
  eyeHeight?: number
  /** Keep the whole exterior in frame on a portrait screen. */
  fitHouseInPortrait?: boolean
  /** Optional composition for a walk view on a portrait screen. */
  portrait?: { pos: V3; target: V3; fov?: number; horizontalFov?: number; lensShift?: number; eyeHeight?: number }
}

export interface HotspotSpec {
  id: string
  level: string
  position: V3
  room?: string
  kind: 'info' | 'photo' | 'link' | 'view'
  title: string
  body: string
  image?: string
  link?: string
  /** ID of a named camera view in this home. */
  view?: string
}

export interface Mound {
  x: number
  z: number
  rx: number
  rz: number
  h: number
  rot?: number
}

export interface PlantBed {
  id: string
  poly: V2[]
  /** ground finish inside the bed */
  ground: 'mulch' | 'pebbles' | 'moss' | 'gravel'
  /** planting density 0..1 */
  density: number
  /** plant palette keys, see landscape/plants.ts */
  plants: string[]
  rocks?: number
}

export interface PathSpec {
  id: string
  pts: V2[]
  width: number
  kind: 'stepping' | 'pavers' | 'gravel' | 'concrete' | 'drive'
}

export interface TreeSpec {
  species: 'fir_big' | 'fir_medium' | 'fir_young' | 'pine_big' | 'pine_small' | 'tree_small'
    // coastal Southern California palette
    | 'palm' | 'kingPalm' | 'stonePine' | 'olive' | 'oak' | 'eucalyptus' | 'jacaranda' | 'chaparral'
  x: number
  z: number
  scale?: number
  rot?: number
}

/**
 * A graded part of a hillside lot. Inside `poly` the ground sits exactly at `y` (the natural undulation is
 * smoothed away); outside it eases back to the natural ground along a bank of `batter` metres per metre,
 * measured from the polygon's edges. Edges listed in `walls` are retaining walls (a walk-out's buried
 * foundation): there is no bank behind them, the ground steps right at the wall.
 */
export interface GradeArea {
  poly: V2[]
  /** absolute ground height inside the polygon */
  y: number
  /** bank slope outside the polygon, height per horizontal metre (default 0.5) */
  batter?: number
  /** 'level' (default) cuts or fills to y; 'cut' only ever lowers the ground (an excavated terrace) */
  mode?: 'level' | 'cut'
  /** polygon edge indices (edge i runs poly[i] -> poly[i+1]) that are retaining walls */
  walls?: number[]
}

export interface SiteSpec {
  climate: 'palisades' | 'woodland' | 'coastal' | 'desert' | 'urban' | 'alpine'
  /** default sky / time */
  sky: 'golden' | 'evening' | 'day' | 'dusk' | 'night'
  /** degrees, direction the sun comes FROM measured from +z toward +x (clockwise seen from above) */
  sunAzimuth: number
  sunElevation: number
  ground: 'lawn' | 'meadow' | 'desert' | 'gravel'
  /** hillside lot: flat pad around the house, falling toward `toward` (deg, from +z toward +x) and rising behind */
  slope?: {
    toward: number; grade: number; rise?: number; flat?: number; drop?: number
    /** graded areas applied in order over the natural ground (building pads, walk-out cuts); see GradeArea */
    grading?: GradeArea[]
  }
  /** a sea on the downhill horizon (needs slope) */
  ocean?: boolean
  mounds?: Mound[]
  /** Traced property boundary in plan coordinates (metres). */
  boundary?: V2[]
  /** Maintained ground in plan, feathered into the surrounding terrain. */
  turf?: V2[][]
  beds?: PlantBed[]
  paths?: PathSpec[]
  trees?: TreeSpec[]
  /** dense tree ring at a distance (woodland) */
  forest?: { inner: number; outer: number; count: number; species: TreeSpec['species'][] }
  /** loose scattered rock clusters */
  rocks?: { x: number; z: number; r: number; n: number }[]
  /** lawn exclusion: no grass blades within these polygons (house footprint is excluded automatically) */
  noGrass?: V2[][]
}

export interface Finishes {
  siding: string
  metal: string
  stucco: string
  roof: string
  trim: string
  frames: FrameColor
  door: string
  interior: string
}

export interface HomeOption {
  id: string
  label: string
  choices: { id: string; label: string; siding?: { slot: 'primary' | 'secondary'; finish: string };
    roofs?: Record<string, Partial<Pick<RoofSpec, 'kind' | 'dir' | 'eave' | 'ridge' | 'flatSurface'>>>;
    hideFurniture?: string[]; unfurnished?: boolean }[]
}

export interface HomeSpec {
  id: string
  /** Revision of a shipped plan. Local edits inherit the revision they were based on. */
  planRevision?: number
  name: string
  collection: string
  tagline: string
  description: string
  facts: HomeFacts
  /** which finish families this home offers (used by the UI) */
  finishOptions: (keyof Finishes)[]
  finishes: Finishes
  site: SiteSpec
  /** Style family retained by custom homes copied from this plan. */
  interiorStyles?: 'la-rebuild'
  /** Opening light preset independent of the site's sun orientation. */
  openingLight?: { sky: SiteSpec['sky']; sunElevation: number }
  interiorLighting?: {
    /** Upper hemisphere tint for diffuse daylight in walk mode. */
    daylightTint?: string
    /** Scale for the authored diffuse irradiance atlases, applied across both presets. */
    bakedIrradianceScale?: number
    /** Use the sky environment for reflections throughout the interior. */
    reflections?: 'sky'
  }
  levels: LevelSpec[]
  roofs: RoofSpec[]
  /** Exterior roof finishes and equipment. Equipment positions are offsets from the roof centre. */
  roofDetails?: Record<string, {
    metalProfile?: 'corrugated'
    services?: { kind: 'vent' | 'condenser' | 'drain'; at: V2 }[]
  }>
  platforms?: PlatformSpec[]
  furniture?: FurnitureItem[]
  lights?: LightSpec[]
  views: ViewSpec[]
  hotspots?: HotspotSpec[]
  variants?: HomeOption[]
  /** Optional guided tour in presentation order, using the home's named views. */
  tour?: { view: string; title: string; caption: string }[]
  /** height of the exposed foundation band */
  plinth?: number
}

export const DEFAULT_EXT_THICKNESS = 0.32
export const DEFAULT_INT_THICKNESS = 0.12
