import type { InteriorPalette } from '../../engine/materials'
import type { FurnitureItem, HomeSpec } from '../spec'
import { WALL_FINISHES, wallRoomKey } from '../wallFinish'
import type { PaintableFace, WallPaint } from '../wallFinish'
import solvedLayouts from './laRebuildLayouts.json'

export const LA_DEFAULT_STYLE = 'california-modern'

type Params = NonNullable<FurnitureItem['p']>
interface Style {
  id: string
  palette: InteriorPalette
  description: string
  kitchen: { hood: string; fascia: string; bowl?: string; fruit?: string; kettle?: string; backsplash?: string; woodBase?: boolean }
  materials: [string, string, string, string]
  details: string
  walls: { rooms: Record<string, string>; accents?: Record<string, string> }
  furniture: {
    sofa: Params; lounge: Params; table: Params; dining: Params; chair: Params; stool: Params
    bed: Params; guest: Params; nightstand: Params; vanity: Params; upper: string
    pendant: Params; lamp: Params; floorLamp: Params; rug: Params
    art: [number | string, number | string, number | string, number | string, number | string]; frame: string; vase: Params
    loungeType?: string; ceiling: Params; duvet: string; dressing: string; lumbar?: string; throwColor: string
  }
}

export const LA_REBUILD_STYLES: Style[] = [
  {
    id: LA_DEFAULT_STYLE,
    palette: {
      label: 'Palisades Coastal', wall: '#f4f1e8', ceiling: '#fcfbf7', floor: 'light_oak_floor', floorAlbedo: { color: '#e8ddc4', tile: 2.0, grain: 0.85, roughness: 0.72 },
      cabinet: 'white_oak_veneer', cabinetTint: '#f8efe0', counter: 'travertine', counterTint: '#f9f1e3',
      tile: 'travertine', tileTint: '#ebd6bc', fabric: '#efe9de', leather: '#653c24', fabricAccent: '#6f7650', metal: '#a8834f', rug: '#cfc3ab', linen: '#e6dccb',
    },
    kitchen: { hood: 'plaster', fascia: 'slab', bowl: '#a65d3c', fruit: 'lemon', backsplash: 'limestone', woodBase: true },
    description: 'Ivory plaster, whitewashed oak flooring, pale oak cabinetry and honed travertine.',
    materials: ['Ivory plaster', 'Whitewashed oak', 'Pale oak', 'Honed travertine'],
    details: 'Travertine, cane-backed oak chairs, sculptural plaster pendants a cognac sling chair, a vintage wool rug and a potted olive tree.',
    walls: { rooms: { bath: 'ivory-zellige' } },
    furniture: {
      sofa: { style: 'track', len: 2.38, seats: 2, arm: 'slope', model: 'sofa_linen', stageThrow: true, tailored: true, throwTone: '#874a2e' }, lounge: { len: 0.77, depth: 0.78, style: 'sling', procedural: true },
      table: { shape: 'organic', material: 'stone', procedural: true, len: 1.08, wid: 0.58, staging: 2 }, dining: { len: 1.34, wid: 0.75, legs: 'trestle', model: 'dining_table_trestle' },
      chair: { style: 'cane', fabric: 'accent', procedural: true }, stool: { style: 'cane', seat: 'leather', dia: 0.38, procedural: true },
      bed: { style: 'cane', headH: 0.87, procedural: true }, guest: { style: 'cane', headH: 0.95, procedural: true }, nightstand: { style: 'cane' },
      vanity: { style: 'oak', mirrorShape: 'arch', fixture: 'brass' }, upper: 'shelves', pendant: { style: 'bell', finish: 'plaster', dia: 0.40 }, lamp: { h: 0.48, style: 'terracotta', procedural: true }, floorLamp: { h: 1.48, model: 'floor_lamp_tripod' },
      rug: { pattern: 'vintage', field: '#c3a379' }, art: [65937, 'gen:california-bands', 64818, 65925, 'gen:california-gesture'], frame: 'oak', vase: { h: 0.24, branches: 3, tone: '#b66f53', procedural: true },
      ceiling: { style: 'drum', dia: 0.40 }, duvet: '#e6d9c1', dressing: 'hotel', lumbar: '#6f7650', throwColor: '#874a2e',
    },
  },
  {
    id: 'japandi',
    palette: {
      label: 'Japandi', wall: '#ddd4c4', ceiling: '#efe8dc', floor: 'light_oak_floor', floorAlbedo: { color: '#b0a08a', tile: 1.38, grain: 0.42, roughness: 0.86 },
      cabinet: 'ash_veneer', cabinetTint: '#7b7b75', counter: 'concrete', counterTint: '#706b61',
      tile: 'concrete', tileTint: '#bdb2a0', fabric: '#d7ccbb', fabricAccent: '#605944', metal: '#50493d', rug: '#cdbb98', linen: '#efe8dc', wood: { tex: 'ash_veneer', tint: '#c2bdb0' },
    },
    kitchen: { hood: 'ash-box', fascia: 'reeded', bowl: '#34312d', kettle: '#2a2a28' },
    description: 'Low ash frames, ribbed paper lighting and quiet clay and charcoal finishes.',
    materials: ['Clay plaster', 'Muted oak boards', 'Smoked ash veneer', 'Charcoal mineral worktop'],
    details: 'Low ash seating, woven cord, ribbed paper lanterns and Hiroshige woodblock prints.',
    walls: { rooms: { bath: 'warm-terrazzo' }, accents: { 'w-master-back': 'oak-slats' } },
    furniture: {
      sofa: { style: 'platform', len: 2.24, depth: 0.87, seats: 2, tailored: true, noThrow: true }, lounge: { style: 'oak-lounge', procedural: true, len: 0.74, depth: 0.78, upholstery: 'linen', seatH: 0.34 },
      table: { shape: 'rect', material: 'walnut', len: 1.03, wid: 0.55, h: 0.30, staging: 1 }, dining: { len: 1.31, wid: 0.72, legs: 'trestle', procedural: true },
      chair: { style: 'rail', seat: 'cord', wood: 'dark', procedural: true }, stool: { style: 'saddle', dia: 0.37, frame: 'wood', procedural: true },
      bed: { style: 'platform', procedural: true, headH: 0.69, platform: 0.17 }, guest: { style: 'platform', headH: 0.74, platform: 0.17, procedural: true }, nightstand: { style: 'slab' },
      vanity: { style: 'vessel', mirrorShape: 'capsule', sconce: 'paper', fixture: 'black' }, upper: 'cabinets', pendant: { style: 'washi', dia: 0.28 },
      lamp: { style: 'paper', procedural: true }, floorLamp: { procedural: true, shade: 'washi', base: 'wood', stem: 'wood', h: 1.44 },
      rug: { pattern: 'bound-oat', field: '#cbb99b' }, art: [56905, 81574, 4374, 10926, 'gen:enso'], frame: 'black', vase: { h: 0.22, branches: 1, tone: '#3a3530', procedural: true },
      ceiling: { style: 'paper', dia: 0.47 }, duvet: '#b1a58d', dressing: 'low', throwColor: '#474239',
    },
  },
  {
    id: 'mid-century-modern',
    palette: {
      label: 'Mid-Century Modern', wall: '#eae1ce', ceiling: '#f0e9df', floor: 'oak_floor', floorAlbedo: { color: '#8e603e', tile: 1.65, grain: 0.85, roughness: 0.59 },
      cabinet: 'walnut_veneer', cabinetTint: '#c99677', counter: 'travertine_warm', counterTint: '#e7ceaf',
      tile: 'glazed_tile', tileTint: '#a69666', fabric: '#8f5f43', fabricAccent: '#b5853f', metal: '#af7d40', rug: '#c2a688', linen: '#e4d7bd', leather: '#6e3f22',
    },
    kitchen: { hood: 'walnut-step', fascia: 'walnut', fruit: 'orange' },
    description: 'Walnut cabinetry, a saddle-leather sofa, amber textiles and geometric art.',
    materials: ['Cream plaster', 'Smoked oak boards', 'Walnut veneer', 'Warm travertine'],
    details: 'Saddle leather, molded chairs, a geometric wool rug and opal globes.',
    walls: { rooms: { bath: 'sage-stack-bond' }, accents: { 'w-east-master': 'fluted-walnut' } },
    furniture: {
      sofa: { style: 'midcentury', len: 2.33, depth: 0.86, material: 'leather', seats: 3, tailored: true, throwTone: '#b98a2c' },
      loungeType: 'model:lounge_chair', lounge: { len: 0.80, depth: 0.82 },
      table: { shape: 'oval', material: 'walnut', legged: true, len: 1.16, wid: 0.60, staging: 0 },
      dining: { shape: 'round', len: 1.03, wid: 1.03, legs: 'pedestal', top: 'stone', wood: 'dark', procedural: true },
      chair: { style: 'molded', wood: 'dark', procedural: true }, stool: { style: 'swivel', dia: 0.35, seat: 'leather', procedural: true },
      bed: { style: 'slatted', base: 'tapered', procedural: true, headH: 0.87, woodFinish: 'walnut' }, guest: { style: 'slatted', base: 'tapered', procedural: true, headH: 0.89, woodFinish: 'walnut' }, nightstand: { style: 'credenza', wood: 'dark' },
      vanity: { style: 'credenza', mirrorShape: 'oval', sconce: 'globe', fixture: 'brass' }, upper: 'cabinets', pendant: { style: 'globe', dia: 0.30 },
      lamp: { style: 'mushroom', procedural: true }, floorLamp: { arc: true },
      rug: { pattern: 'bauhaus', field: '#e3d3b0' }, art: ['gen:arcs', 65920, 'gen:blocks', 'gen:bands', 'gen:midcentury-bands'], frame: 'black', vase: { h: 0.25, branches: 3, tone: '#b78735', procedural: true },
      ceiling: { style: 'globe', dia: 0.32 }, duvet: '#cbb285', dressing: 'tailored', lumbar: '#356965', throwColor: '#b98a2c',
    },
  },
  {
    id: 'coastal',
    palette: {
      label: 'Coastal', wall: '#f0f2ef', ceiling: '#faf8f0', floor: 'light_oak_floor', floorAlbedo: { color: '#d6cbb8', tile: 2.3, grain: 0.35, roughness: 0.78 },
      cabinet: null, cabinetTint: '#88aaa5', counter: 'marble', counterTint: '#ffffff',
      tile: 'glazed_tile', tileTint: '#d0dadd', fabric: '#f2e7d3', fabricAccent: '#63838a', metal: '#a8997d', rug: '#ece7dc', wood: { tex: 'white_oak_veneer', tint: '#f6eee3', albedo: '#c9bba1' }, linen: '#f4f1ea',
    },
    kitchen: { hood: 'coastal', fascia: 'shiplap', bowl: '#f3efe5', fruit: 'lemon' },
    description: 'Bleached oak, sea-glass cabinetry, woven details and harbor sketches.',
    materials: ['Shell white', 'Bleached oak', 'Sea-glass painted cabinetry', 'Pale marble'],
    details: 'Bleached timber, rattan seating, a striped rug and shell-white linen.',
    walls: { rooms: { bath: 'sea-glass-subway', bedroom: 'wainscot' } },
    furniture: {
      sofa: { style: 'track', len: 2.58, depth: 0.91, seats: 3, model: 'sofa_beige' }, lounge: { style: 'rattan', procedural: true, len: 0.78, depth: 0.80 },
      table: { shape: 'round', material: 'wood', procedural: true, len: 0.83, wid: 0.83, staging: 1 }, dining: { len: 1.24, wid: 0.79, legs: 'trestle', procedural: true },
      chair: { style: 'ladder', seat: 'rush', procedural: true }, stool: { dia: 0.38, procedural: true, style: 'rattan' }, bed: { style: 'slipcover', headH: 0.84, procedural: true },
      guest: { style: 'slipcover', headH: 0.91, procedural: true }, nightstand: { style: 'shaker' }, vanity: { style: 'shaker', sconce: 'woven', fixture: 'nickel' }, upper: 'shelves',
      pendant: { style: 'woven', dia: 0.43 }, lamp: { style: 'woven', procedural: true, h: 0.48 }, floorLamp: { boundShade: true },
      rug: { pattern: 'stripe', field: '#ece7dc', line: '#426b7f', lineW: 0.055 }, art: [16821, 14598, 14620, 16487, 81537], frame: 'oak', vase: { h: 0.20, branches: 3, tone: '#5d7f9a', procedural: true },
      ceiling: { style: 'woven', dia: 0.42 }, duvet: '#f2eee4', dressing: 'quilt', lumbar: '#7594a1', throwColor: '#608694',
    },
  },
  {
    id: 'warm-minimal-organic',
    palette: {
      label: 'Warm Minimal/Organic', wall: '#e7dacd', ceiling: '#f3e8db', floor: 'oak_floor', floorAlbedo: { color: '#927a64', tile: 1.85, grain: 0.38, roughness: 0.87 },
      cabinet: 'walnut_veneer', cabinetTint: '#8f7661', counter: 'travertine_warm', counterTint: '#ddc9b4',
      tile: 'travertine_warm', tileTint: '#e2c5aa', fabric: '#e4d2ba', fabricAccent: '#a58970', metal: '#715846', rug: '#c5b6a4', linen: '#e0d5c6', ceramic: '#ac9784', wood: { tex: 'walnut_veneer', tint: '#9b8270' }, lampShade: '#efe5d6',
    },
    kitchen: { hood: 'curved', fascia: 'plaster' },
    description: 'Rounded bouclé, warm plaster, smoked walnut and sculptural travertine.',
    materials: ['Warm mineral plaster', 'Smoked oak boards', 'Walnut cabinetry', 'Honed travertine'],
    details: 'Rounded seating, a stone pedestal table, plaster lights and clay-toned art.',
    walls: { rooms: { bath: 'tadelakt' } },
    furniture: {
      sofa: { style: 'cloud', len: 2.42, depth: 0.95, seats: 2, upholstery: 'boucle', boucleTone: '#b39278', tailored: true, throwTone: '#d5bda3' }, lounge: { style: 'tub', procedural: true, len: 0.79, depth: 0.77, boucleTone: '#b39278' },
      table: { shape: 'round', material: 'stone', len: 0.87, wid: 0.87, h: 0.31, staging: 3 },
      dining: { shape: 'oval', len: 1.37, wid: 0.84, legs: 'pedestal', base: 'stone', top: 'stone', procedural: true }, chair: { style: 'barrel', procedural: true, fabric: 'main' },
      stool: { style: 'monolith', dia: 0.38, frame: 'wood', procedural: true }, bed: { style: 'upholstered', procedural: true, channels: 1, headH: 0.89, crown: 'arch', upholstery: 'boucle' },
      guest: { style: 'upholstered', channels: 1, headH: 0.96, crown: 'arch', upholstery: 'boucle', procedural: true }, nightstand: { style: 'stone' }, vanity: { style: 'plaster', mirrorShape: 'round', sconce: 'alabaster', fixture: 'bronze' }, upper: 'cabinets',
      pendant: { style: 'dome', finish: 'plaster', dia: 0.44 }, lamp: { style: 'plaster', procedural: true, h: 0.47 }, floorLamp: { procedural: true, base: 'stone', stem: 'brass', h: 1.52 },
      rug: { pattern: 'carved', field: '#e4d1b6' }, art: ['gen:clay-relief', 'gen:clay-sun', 'gen:clay-bands', 'gen:clay-blocks', 'gen:clay-dining'], frame: 'float', vase: { h: 0.33, branches: 4, tone: '#bba389', dried: true, procedural: true },
      ceiling: { style: 'dome', finish: 'plaster', dia: 0.44 }, duvet: '#e1c6ab', dressing: 'layered', lumbar: '#c7a789', throwColor: '#a97d57',
    },
  },
]

export function laInteriorStyle(id: string): Style {
  // Map the old share-link finishes to the corresponding design direction.
  const canonical = id === 'walnut' ? 'mid-century-modern' : id === 'ash' ? 'japandi' : id
  return LA_REBUILD_STYLES.find((style) => style.id === canonical) ?? LA_REBUILD_STYLES[0]
}

const piece = (id: string, type: string, x: number, z: number, p?: Params, rot?: number, y?: FurnitureItem['y']): FurnitureItem =>
  ({ id, type, x, z, ...(p && { p }), ...(rot !== undefined && { rot }), ...(y !== undefined && { y }) })

export function laInteriorInventory(id: string): Record<string, FurnitureItem[]> {
  const style = laInteriorStyle(id)
  const f = style.furniture
  const california = style.id === LA_DEFAULT_STYLE
  const coastal = style.id === 'coastal'
  const warm = style.id === 'warm-minimal-organic'
  id = style.id
  const art = (id: string, x: number, z: number, print: number | string, w: number, h: number) =>
    piece(id, 'art', x, z, { print, frame: f.frame, w, h }, 0, 1.65)
  const rug = (id: string, x: number, z: number, len: number, wid: number) =>
    piece(id, 'rug', x, z, { ...f.rug, woven: true, len, wid, ...(coastal && id !== 'living-rug' && {
      field: id === 'guest-rug' ? '#d7e0db' : '#e9e2d4',
    }) })
  const lamp = (id: string, x: number, z: number, y = 0.97) => piece(id, 'tableLamp', x, z, f.lamp, 0, y)
  const pendant = (id: string, x: number, z: number, dia: number, table?: string) =>
    piece(id, 'pendant', x, z, { ...f.pendant, dia, ...(table && { table }) }, 0, 'ceiling')
  const storage: Params = id === 'mid-century-modern' ? { woodFinish: 'walnut', procedural: true }
    : id === 'coastal' ? { procedural: true } : { procedural: false }
  const { fabric, linen, fabricAccent } = style.palette
  const wardrobe = { open: true, len: 1.48, d: 0.32, h: 2.30,
    garmentMain: fabric, garmentLinen: linen ?? '#f4eee4', garmentAccent: fabricAccent }
  const chairOffset = (key: 'len' | 'wid') => Number(f.dining[key]) / 2 + 0.105
  const treatment = (id: string, x: number, z: number, w: number, h: number, rot: number, shade?: number) =>
    piece(id, 'curtain', x, z, { w, h, ...(shade ? { kind: 'shade', shadeH: shade } : { open: 0.78 }),
      maxCols: 40, sewn: true }, rot)
  const roman = id === 'japandi'
  const bedTextiles = { dressing: f.dressing, duvet: f.duvet, throwColor: f.throwColor, ...(f.lumbar && { lumbar: f.lumbar }) }
  const { hood, fascia, bowl, fruit, kettle, backsplash, woodBase } = style.kitchen
  const bedroomPendant = (id: string, x: number, z: number) =>
    piece(id, 'pendant', x, z, { ...f.ceiling, drop: 0.22 }, 0, 'ceiling')
  return {
    garage: [
      piece('shelves', 'shelving', 0.305, -1.68, { len: 1.48, d: 0.34, h: 1.72, contents: 'bins' }, 90),
      piece('garage-bench', 'bench', 0.75, -2.73, { len: 1.08, d: 0.36, h: 0.78, utility: true }, 0),
    ],
    great: [
      piece('kitchen-run', 'kitchenRun', 3.995, 0.67, { len: 3.76, sinkAt: -1.29, rangeAt: 0.09, uppers: f.upper, hood, ...(backsplash && { backsplash }), veneer: true, ...(coastal && { doors: 'shaker', backsplashH: 0.99 }) }, 90),
      piece('peninsula', 'island', 5.81, 0.89, { len: 3.97, depth: 0.66, seats: 3, fascia, dressed: true, ...(woodBase && { woodBase }), ...(bowl && { bowl }), ...(fruit && { fruit }), ...(kettle && { kettle }) }, 90),
      ...[-0.33, 0.38, 1.09].map((z, i) => piece('stool-' + i, 'barStool', 6.34, z, f.stool, -90)),
      ...[-0.30, 0.86, 2.02].map((z, i) => pendant(`peninsula-pendant-${i + 1}`, 5.81, z, Number(f.pendant.dia))),
      piece('fireplace', 'fireplace', 9.36, -2.626, { len: 1.66, h: 1.16, enclosedBurner: true }, 0),
      piece('sofa', 'sofa', 9.23, 1.43, f.sofa, 180),
      piece('coffee', 'coffeeTable', 9.23, 0.34, f.table, 180),
      piece('lounge', f.loungeType ?? 'armchair', 8.44, -0.95, f.lounge, 53),
      piece('living-lamp', 'floorLamp', california ? 9.42 : id === 'mid-century-modern' ? 9.16 : 7.54,
        california ? 2.53 : id === 'mid-century-modern' ? 2.42 : 1.20, f.floorLamp, id === 'mid-century-modern' ? 180 : 0),
      piece('dining-table', 'diningTable', 7.16, -1.93, { ...f.dining, curated: true }),
      ...[[-chairOffset('len'), 0, 90], [chairOffset('len'), 0, -90], [0, -chairOffset('wid'), 0], [0, chairOffset('wid'), 180]].map(([x, z, rot], i) =>
        piece('dining-chair-' + i, 'diningChair', 7.16 + x, -1.93 + z, f.chair, rot)),
      {
        ...pendant('dining-pendant', 7.16, -1.93, Math.max(warm ? 0.52 : 0.38, Number(f.pendant.dia)), 'dining-table'),
        ...(roman && { p: { ...f.pendant, dia: 0.46, style: 'paper', table: 'dining-table' } }),
      },
      rug('living-rug', 9.27, 0.15, 3.05, 2.44),
      { ...art('living-art', 9.36, -2.865, f.art[0], california ? 1.20 : 1.30, california ? 0.74 : 0.73), y: 1.73 },
      { ...art('dining-art', 6.17, -2.865, f.art[4], roman ? 0.85 : 1.00, 0.73), y: 1.76 },
      warm ? piece('living-plant', 'plantPot', 10.00, 0.55,
        { h: 0.65, branches: 7, tall: true, dried: true, branchRadius: 0.008, tone: '#aa8266', procedural: true })
        : roman ? piece('living-plant', 'plantPot', 7.60, 1.52, { species: 'bonsai', procedural: true }, 0, 0.94)
          : piece('living-plant', 'plantPot', california ? 7.79 : id === 'mid-century-modern' ? 10.47 : 9.53,
            id === 'mid-century-modern' ? 0.54 : 2.54, {
            h: california ? 2.06 : id === 'mid-century-modern' ? 0.71 : 1.47, seed: 173, procedural: true,
            ...(california && { species: 'olive', leaves: 420, crownWidth: 0.85, leafTone: '#768858', potTone: '#9b5638' }),
            ...(coastal && { pot: 'basket' }),
          }),
      piece('living-side-table', 'coffeeTable', roman ? 7.60 : 7.75, roman ? 1.52 : 1.55,
        { shape: 'round', material: roman ? 'walnut' : warm ? 'stone' : 'wood', len: 0.36, wid: 0.36, h: 0.49, procedural: true, undressed: true }),
      treatment('living-drape', 8.06, 2.87, roman ? 2.06 : 2.90, roman ? 2.87 : 3.15, 180, roman ? 0.71 : undefined),
      treatment('kitchen-shade', 4.58, 2.87, 1.04, 2.30, 180, 0.38),
      piece('dining-vessel', 'vase', 7.16, -1.93, f.vase, 0, 1.20),
    ],
    hall: [
      art('hall-art', 11.96, -1.077, f.art[1], 0.52, 0.64),
      rug('hall-runner', 12.60, -0.24, 2.32, 1.25),
    ],
    bath: [
      piece('shower', 'shower', 15.05, -1.40, { w: 0.90, d: 0.80, wallFlange: 0.027, riser: 0.19, fixture: f.vanity.fixture }, -90),
      piece('toilet', 'toilet', 15.10, -0.56, {}, -90),
      piece('vanity', 'vanity', 15.25, 0.27, { ...f.vanity, len: 0.62, depth: 0.37, sinks: 1, upstand: 'stone', listing: true }, -90),
      piece('bath-towel-rail', 'towelRail', 15.42, -0.64, { tone: fabricAccent, finish: f.vanity.fixture }, -90, 1.64),
      { ...art('bath-art', 15.42, -0.67, f.art[1], 0.35, 0.42), y: 1.72, rot: -90 },
      piece('bath-mat', 'rug', 14.55, -0.27, { kind: 'mat', len: 0.90, wid: 0.61 }, 90),
    ],
    bedroom: [
      piece('guest-bed', 'bed', 14.22, 1.92, { size: 'twin', ...f.guest, ...bedTextiles, compactBedding: true, throwDepth: 0.34 }, -90),
      piece('guest-nightstand', 'nightstand', 15.22, 1.15, { ...storage, ...f.nightstand, procedural: true, w: 0.32 }, -90),
      lamp('guest-lamp', 15.22, 1.15),
      piece('guest-dresser', 'dresser', 11.76, 2.37, { ...storage, len: 0.78, d: 0.32 }, 90),
      rug('guest-rug', 13.45, 1.91, 1.78, 1.53),
      treatment('guest-drape', 14.06, 2.87, roman ? 2.06 : 2.40, 2.45, 180, roman ? 0.45 : undefined),
      bedroomPendant('guest-ceiling', 13.65, 2.02),
      { ...art('guest-art', 15.41, 1.92, f.art[2], 0.82, 0.60), y: 1.86, rot: -90 },
    ],
    master: [
      piece('primary-bed', 'bed', 14.35, -4.80, { ...f.bed, ...bedTextiles, size: 'full', headH: Math.min(0.748, Number(f.bed.headH)), platform: f.bed.platform ?? 0.224, lowProfile: true }, 0),
      piece('primary-nightstand', 'nightstand', 13.04, -5.74, { ...storage, ...f.nightstand, procedural: true, w: 0.35, d: 0.34, h: 0.52 }, 0),
      piece('primary-nightstand-2', 'nightstand', 15.27, -5.74, { ...storage, ...f.nightstand, procedural: true, w: 0.3, d: 0.34, h: 0.52 }, 0),
      lamp('primary-lamp', 13.04, -5.74),
      lamp('primary-lamp-2', 15.27, -5.74),
      piece('primary-dresser', 'dresser', 14.88, -2.26, { ...storage, len: 1.06, d: 0.36 }, 180),
      rug('primary-rug', 14.03, -4.18, 2.41, 1.90),
      california
        ? piece('primary-dresser-vase', 'plantPot', 15.09, -2.26, { h: 0.64, species: 'fiddle', leaves: 30, potTone: '#ad7050', procedural: true }, 0, 1.23)
        : piece('primary-dresser-vase', 'vase', 15.09, -2.26, f.vase, 0, 1.23),
      { ...art('primary-art', 15.435, -4.30, f.art[3], 1.25, 0.68), y: 1.62, rot: -90 },
      treatment('primary-shade', 14.09, -5.85, 2.0, 2.25, 0, 0.43),
      treatment('primary-drape', 12.71, -4.48, 2.35, 2.33, 90, roman ? 0.38 : undefined),
      bedroomPendant('primary-ceiling', 14.02, -4.30),
    ],
    closet: [
      piece('closet-storage', 'wardrobe', 11.97, -2.697, { ...wardrobe, len: 0.94 }),
      piece('closet-runner', 'rug', 11.94, -1.98, { len: 1.28, wid: 0.68, pattern: 'jute' }, 90),
    ],
  }
}

export const laOutdoorFurniture: FurnitureItem[] = [
  piece('deck-rug', 'rug', 8.26, -5.27, { len: 2.88, wid: 2.18, pattern: 'jute', procedural: true }),
  piece('deck-sofa', 'outdoorSofa', 7.99, -6.08, { len: 2.02, depth: 0.77 }),
  piece('deck-chair', 'outdoorChair', 6.87, -4.82, {}, 110),
  piece('deck-coffee', 'outdoorCoffeeTable', 8.10, -4.98, { w: 0.93, d: 0.52 }),
  piece('deck-chair-east', 'outdoorChair', 9.92, -5.40, { len: 0.71, depth: 0.73 }, -90),
  piece('garden-table', 'outdoorCoffeeTable', 3.96, -6.11, { w: 0.57, d: 0.56 }),
  piece('deck-lantern', 'planterUrn', 10.87, -6.05, { h: 0.49, seed: 4 }),
  piece('deck-planter', 'lowPlanter', 10.93, -3.58),
  piece('entry-urn', 'planterUrn', 11.98, 4.20, { h: 0.67, seed: 12 }),
  piece('garden-bench', 'outdoorSofa', 4.83, -6.08, { len: 1.48, depth: 0.68 }, 90),
  piece('heat-pump', 'model:aircon', -0.98, -1.84, {}, 90),
]

type Pose = Pick<FurnitureItem, 'id' | 'x' | 'z' | 'rot' | 'y'> & { len?: number; wid?: number }
const layouts = solvedLayouts as Partial<Record<string, Pose[]>>

/** Full inventories share the shell and the outdoor pieces. Layouts are baked with relayoutRoom. */
export function laStyledFurniture(id: string): FurnitureItem[] {
  const inventory = Object.values(laInteriorInventory(id)).flat()
  const style = laInteriorStyle(id).id
  const positions = new Map(layouts[style]?.map((pose) => [pose.id, pose]))
  const outdoor = laOutdoorFurniture.map((item) => {
    if (item.id === 'deck-chair' && style === 'warm-minimal-organic') {
      return { ...item, p: { ...item.p, procedural: true, len: 0.74, depth: 0.78 } }
    }
    if (item.id === 'deck-lantern' && style === LA_DEFAULT_STYLE) {
      return { ...item, type: 'plantPot', p: { h: 0.68, species: 'olive', leaves: 46, seed: 4, potTone: '#ad7861', procedural: true } }
    }
    return item
  })
  return [...inventory.map((item) => {
    const pose = positions.get(item.id)
    if (!pose) return item
    const { len, wid, ...placement } = pose
    return { ...item, ...placement, ...(len !== undefined && { p: { ...item.p, len, wid: wid! } }) }
  }), ...outdoor]
}

export function hasLaInteriors(home: HomeSpec): boolean {
  return home.id === 'la-rebuild' || home.interiorStyles === 'la-rebuild'
}

export function laStyleWallPaint(home: HomeSpec, id: string, faces: Iterable<PaintableFace>, paint: WallPaint): WallPaint {
  const style = laInteriorStyle(id)
  const level = home.levels.find(({ id }) => id === 'main')
  if (!level) return paint
  const index = (id: string) => WALL_FINISHES.findIndex((finish) => finish.id === id)
  const rooms = Object.fromEntries(level.rooms.flatMap((room) => {
    const finish = style.walls.rooms[room.id]
    return finish ? [[wallRoomKey(level.id, room.id), index(finish)]] : []
  }))
  const accents: WallPaint['faces'] = {}
  for (const face of faces) {
    if (!face.room || Object.hasOwn(paint.rooms, face.room)) continue
    const [levelId, wall] = JSON.parse(face.id) as [string, string]
    const finish = levelId === level.id ? style.walls.accents?.[wall] : undefined
    if (finish) accents[face.id] = index(finish)
  }
  return { rooms: { ...rooms, ...paint.rooms }, faces: { ...accents, ...paint.faces } }
}

export function laStyleWallDefault(id: string, room: string): string {
  const style = laInteriorStyle(id)
  const [, roomId] = JSON.parse(room) as [string, string]
  const finishId = style.walls.rooms[roomId]
  return WALL_FINISHES.find(({ id }) => id === finishId)?.label ?? style.materials[0]
}

/** Preserve furniture edits and added pieces when the authored plan is configured or reopened. */
export function laSpecWithInterior(home: HomeSpec, id: string): HomeSpec {
  const style = laInteriorStyle(id).id
  if (home.finishes.interior === style) return home
  const base = new Map(laStyledFurniture(home.finishes.interior).map((item) => [item.id, JSON.stringify(item)]))
  const next = new Map(laStyledFurniture(style).map((item) => [item.id, item]))
  const furniture = home.furniture?.map((item) =>
    JSON.stringify(item) === base.get(item.id) ? next.get(item.id) ?? item : item)
  return { ...home, furniture, finishes: { ...home.finishes, interior: style } }
}
