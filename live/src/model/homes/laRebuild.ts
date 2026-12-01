import type { HomeSpec, ViewSpec } from '../spec'
import { LA_DEFAULT_STYLE, laStyledFurniture } from './laRebuildStyles'

// Traced from CUBY – House for LA Rebuild Program, sheet 1.
// +x east, +z toward the street. Exterior dimensions are to the outside faces.
// Roof heights, sill heights and materials are visualization assumptions.
const E = 0.45 // finished floor elevation

type Station = [x: number, z: number, aimX: number, aimZ: number, fov: number, shift: number]

function interiorView(id: string, name: string, desktop: Station, phone: Station, eyeHeight = 1.32, portraitEyeHeight = eyeHeight): ViewSpec {
  const pose = ([x, z, aimX, aimZ, , lensShift]: Station, height: number) => ({
    pos: [x, E + height, z] as ViewSpec['pos'],
    target: [aimX, E + height, aimZ] as ViewSpec['target'],
    lensShift,
  })
  return {
    id, name, mode: 'walk', ...pose(desktop, eyeHeight), eyeHeight, fov: desktop[4],
    portrait: { ...pose(phone, portraitEyeHeight), eyeHeight: portraitEyeHeight, horizontalFov: phone[4] },
  }
}

export const laRebuild: HomeSpec = {
  id: 'la-rebuild',
  interiorStyles: 'la-rebuild',
  name: 'LA Rebuild',
  collection: 'Pacific Palisades',
  tagline: 'Fire-resilient rebuild, 2 bed + garage',
  description: 'A two-bedroom Palisades rebuild with a galley kitchen, vaulted living room, attached garage, and a six-post covered deck off the primary suite.',
  facts: {
    beds: 2, baths: 1, sqft: 950, width: "51'7\"", depth: "30'8\"", stories: 1,
    extra: ['Attached garage ~225 SF', 'Covered deck 240 SF'],
  },
  finishOptions: ['stucco', 'siding', 'roof', 'trim', 'frames', 'door', 'interior'],
  finishes: {
    siding: 'smoked-oak', metal: 'charcoal', stucco: 'chalk', roof: 'charcoal',
    trim: 'black', frames: 'black', door: 'oak', interior: LA_DEFAULT_STYLE,
  },
  plinth: 0.3,
  openingLight: { sky: 'day', sunElevation: 35 },
  site: {
    climate: 'palisades',
    sky: 'golden',
    sunAzimuth: 310,
    sunElevation: 16,
    ground: 'gravel',
    boundary: [[-4.1, 13.5], [19.95, 13.5], [19.95, -10.5], [-4.1, -10.5]],
    slope: { toward: 142, grade: 0.15, grading: [
      { poly: [[-2.9, 12.2], [18.4, 12.2], [18.4, -8.5], [-2.9, -8.5]], y: 0, batter: 0.34 },
    ] },
    ocean: true,
    beds: [
      { id: 'street-left', poly: [[-3.5, 4.4], [-3.5, 9.7], [-0.42, 9.7], [-0.42, 5.8]], ground: 'gravel', density: 0.43, plants: ['agave', 'aloe', 'grassPlume', 'lavender'], rocks: 3 },
      { id: 'entry-ribbon', poly: [[4.02, 4.07], [4.22, 6.60], [8.95, 6.86], [9.33, 4.07]], ground: 'gravel', density: 0.43, plants: ['rosemary', 'lavender', 'grassPlume'], rocks: 2 },
      { id: 'street-right', poly: [[12.02, 4.30], [12.00, 9.15], [17.55, 8.33], [16.11, 4.30]], ground: 'gravel', density: 0.45, plants: ['agave', 'aloe', 'succulent', 'grassPlume', 'lavender'], rocks: 3 },
      { id: 'west-ribbon', poly: [[-3.4, -4.38], [-3.4, 3.04], [-2.54, 3.04], [-2.54, -4.38]],
        ground: 'gravel', density: 0.50, plants: ['rosemary', 'succulent', 'lavender'], rocks: 1 },
      { id: 'garden-back', poly: [[2.0, -8.40], [0.80, -9.82], [15.25, -9.82], [15.55, -7.82], [8.65, -7.88], [5.0, -8.16]],
        ground: 'gravel', density: 0.53, plants: ['aloe', 'agave', 'grassPlume', 'rosemary', 'lavender'], rocks: 5 },
      { id: 'garden-east', poly: [[16.55, 3.03], [16.55, -6.85], [18.68, -6.34], [18.30, 3.03]],
        ground: 'gravel', density: 0.37, plants: ['agave', 'succulent', 'rosemary', 'grassPlume'], rocks: 3 },
    ],
    paths: [
      { id: 'drive', pts: [[1.73, 3.45], [1.73, 12.8]], width: 3.53, kind: 'drive' },
      { id: 'walk', pts: [[10.46, 5.23], [10.46, 7.75], [9.82, 8.48], [3.42, 8.48]], width: 1.24, kind: 'pavers' },
      { id: 'garden-path', pts: [[-0.12, 5.48], [-1.74, 4.33], [-1.74, -3.82], [-0.69, -5.04], [2.88, -5.46], [5.23, -7.32], [7.55, -7.32]], width: 1.16, kind: 'gravel' },
      { id: 'service-path', pts: [[10.91, 7.25], [15.15, 6.52], [16.23, 4.61], [16.23, -6.82], [15.5, -7.27], [7.55, -7.32]], width: 1.02, kind: 'gravel' },
    ],
    trees: [
      { species: 'olive', x: 16.81, z: 8.40, scale: 0.90, rot: 30 },
      { species: 'olive', x: 1.16, z: -7.76, scale: 0.86, rot: 140 },
      { species: 'oak', x: 19.58, z: -10.05, scale: 0.65, rot: 60 },
    ],
    forest: { inner: 28, outer: 110, count: 40, species: ['oak', 'olive', 'stonePine', 'eucalyptus', 'chaparral', 'chaparral', 'chaparral', 'chaparral', 'chaparral'] },
  },
  levels: [{
    id: 'main', name: 'Main level', elevation: E, ceiling: 2.7,
    corners: {
      garageFrontLeft: [0.065, 3.39], garageFrontRight: [3.46, 3.39],
      frontLeft: [3.46, 3.07], frontHall: [11.37, 3.07], frontRight: [15.59, 3.07],
      eastBedroom: [15.59, 0.85], eastBath: [15.59, -1.95], rearRight: [15.59, -5.98],
      rearPrimary: [12.53, -5.98], deckCorner: [12.53, -3.00], greatBack: [11.37, -3.00],
      garageBackRight: [3.46, -3.00], garageBackLeft: [0.065, -3.00],
      hallNorth: [11.37, -1.17], hallSouth: [11.37, 0.85],
      closetMouth: [12.53, -1.17], bathDoorNorth: [13.96, -1.17],
      bathNorth: [13.96, -1.95], bathSouth: [13.96, 0.85],
    },
    walls: [
      { id: 'w-gar-front', a: 'garageFrontLeft', b: 'garageFrontRight', outside: 'right', cladding: 'board', thickness: 0.13, openings: [
        { id: 'gar-door', kind: 'garage', at: 1.69, width: 2.89, sill: 0, head: 2.28 },
      ] },
      { id: 'w-gar-return', a: 'garageFrontRight', b: 'frontLeft', outside: 'right', cladding: 'stucco', thickness: 0.13 },
      { id: 'w-front-a', a: 'frontLeft', b: 'frontHall', outside: 'right', cladding: 'stucco', thickness: 0.26, openings: [
        { id: 'k-win', kind: 'window', at: 1.10, width: 1.00, sill: 1.10, head: 2.30 },
        { id: 'l-win-a', kind: 'window', at: 4.56, width: 1.98, sill: 0.58, head: 2.35, panes: 2 },
        { id: 'entry', kind: 'door', at: 7.09, width: 1.00, sill: 0, head: 2.15, swing: 'out', canopy: true },
      ] },
      { id: 'w-front-bed', a: 'frontHall', b: 'frontRight', outside: 'right', cladding: 'stucco', thickness: 0.26, openings: [
        { id: 'bed-win', kind: 'window', at: 2.68, width: 2.00, sill: 0.83, head: 2.35, panes: 2 },
      ] },
      ...[
        ['w-east-bed', 'frontRight', 'eastBedroom'],
        ['w-east-bath', 'eastBedroom', 'eastBath'],
        ['w-east-master', 'eastBath', 'rearRight'],
      ].map(([id, a, b]) => ({ id, a, b, outside: 'right' as const, cladding: 'stucco' as const, thickness: 0.30 })),
      { id: 'w-master-back', a: 'rearRight', b: 'rearPrimary', outside: 'right', cladding: 'stucco', thickness: 0.28, openings: [
        { id: 'm-back-win', kind: 'window', at: 1.49, width: 1.96, sill: 0.76, head: 2.25, panes: 2 },
      ] },
      { id: 'w-master-west', a: 'rearPrimary', b: 'deckCorner', outside: 'right', cladding: 'stucco', thickness: 0.27, openings: [
        { id: 'm-slider', kind: 'slider', at: 1.56, width: 1.98, sill: 0, head: 2.20, panes: 2 },
      ] },
      { id: 'w-back-closet', a: 'deckCorner', b: 'greatBack', outside: 'right', cladding: 'stucco', thickness: 0.26 },
      { id: 'w-back-living', a: 'greatBack', b: 'garageBackRight', outside: 'right', cladding: 'stucco', thickness: 0.26 },
      { id: 'w-back-garage', a: 'garageBackRight', b: 'garageBackLeft', outside: 'right', cladding: 'stucco', thickness: 0.13 },
      { id: 'w-west-garage', a: 'garageBackLeft', b: 'garageFrontLeft', outside: 'right', cladding: 'stucco', thickness: 0.13 },
      { id: 'i-garage', a: 'frontLeft', b: 'garageBackRight', thickness: 0.27, outside: 'left', cladding: 'stucco', claddingFrom: 3.23, openings: [
        { id: 'man-door', kind: 'door', at: 5.03, width: 0.94, sill: 0, head: 2.10, interior: true, hinge: 'end', swing: 'out' },
      ] },
      { id: 'i-closet-west', a: 'greatBack', b: 'hallNorth', thickness: 0.19 },
      { id: 'i-great-hall', a: 'hallNorth', b: 'hallSouth', thickness: 0.19, openings: [
        { id: 'hall-passage', kind: 'opening', at: 1.01, width: 1.83, sill: 0, head: 2.35 },
      ] },
      { id: 'i-bed-west', a: 'hallSouth', b: 'frontHall', thickness: 0.19 },
      { id: 'i-closet-hall', a: 'hallNorth', b: 'closetMouth', thickness: 0.19 },
      { id: 'i-primary-hall', a: 'closetMouth', b: 'bathDoorNorth', thickness: 0.19, openings: [
        { id: 'd-master', kind: 'door', at: 0.70, width: 0.88, sill: 0, head: 2.10, swing: 'out' },
      ] },
      { id: 'i-closet', a: 'deckCorner', b: 'closetMouth', thickness: 0.19, openings: [
        { id: 'closet-opening', kind: 'opening', at: 0.91, width: 0.91, sill: 0, head: 2.18 },
      ] },
      { id: 'i-bath-north', a: 'bathNorth', b: 'eastBath', thickness: 0.19 },
      { id: 'i-bath-upper', a: 'bathDoorNorth', b: 'bathNorth', thickness: 0.19 },
      { id: 'i-bath-west', a: 'bathSouth', b: 'bathDoorNorth', thickness: 0.19, openings: [
        { id: 'd-bath', kind: 'door', at: 0.67, width: 0.85, sill: 0, head: 2.10, hinge: 'start' },
      ] },
      { id: 'i-bed-hall', a: 'bathSouth', b: 'hallSouth', thickness: 0.19, openings: [
        { id: 'd-bed', kind: 'door', at: 1.86, width: 0.96, sill: 0, head: 2.10, hinge: 'end' },
      ] },
      { id: 'i-bed-bath', a: 'eastBedroom', b: 'bathSouth', thickness: 0.19 },
    ],
    rooms: [
    { id: 'garage', name: 'Garage', kind: 'garage', poly: ['garageFrontLeft', 'garageFrontRight', 'frontLeft', 'garageBackRight', 'garageBackLeft'], floor: 'concrete', ceilingHeight: 2.43 },
      { id: 'great', name: 'Kitchen & Living', kind: 'living', poly: ['frontLeft', 'frontHall', 'hallSouth', 'hallNorth', 'greatBack', 'garageBackRight'], ceiling: 'vault' },
      { id: 'hall', name: 'Hall', kind: 'hall', poly: ['hallSouth', 'bathSouth', 'bathDoorNorth', 'closetMouth', 'hallNorth'] },
      { id: 'bath', name: 'Bath', kind: 'bath', poly: ['bathSouth', 'eastBedroom', 'eastBath', 'bathNorth', 'bathDoorNorth'], floor: 'tile' },
      { id: 'bedroom', name: 'Bedroom', kind: 'bed', poly: ['frontHall', 'frontRight', 'eastBedroom', 'bathSouth', 'hallSouth'] },
      { id: 'master', name: 'Primary Suite', kind: 'bed', poly: ['closetMouth', 'bathDoorNorth', 'bathNorth', 'eastBath', 'rearRight', 'rearPrimary', 'deckCorner'], ceilingHeight: 2.45 },
      { id: 'closet', name: 'Primary Closet', kind: 'closet', poly: ['hallNorth', 'closetMouth', 'deckCorner', 'greatBack'], ceilingHeight: 2.45 },
    ],
  }],
  roofDetails: {
    'roof-main': { services: [{ kind: 'vent', at: [-2.4, -1.1] }, { kind: 'vent', at: [2.5, 0.45] }, { kind: 'condenser', at: [3.6, -1.9] }] },
  },
  roofs: [
    // main house: tall shed, high at the front, low-sloping to the back
    { id: 'roof-main', kind: 'shed', x: 9.62, z: 0.04, w: 12.36, d: 6.34, eave: E + 3.0, ridge: E + 3.9, dir: 'n',
      overhang: { n: 0.5, s: 0.55, e: 0.45, w: 0 }, soffit: 'white', gutters: true },
    // garage: lower shed, no overhang where it meets the house
    { id: 'roof-garage', kind: 'shed', x: 1.73, z: 0.20, w: 3.46, d: 6.52, eave: E + 2.55, ridge: E + 2.9, dir: 'n',
      overhang: { n: 0.45, s: 0.45, e: 0, w: 0.45 }, soffit: 'white', gutters: true },
    // master bump-out: steps down below the main eave
    { id: 'roof-master', kind: 'shed', x: 14.135, z: -4.57, w: 3.31, d: 3.12, eave: 2.95, ridge: 3.15, dir: 'n',
      overhang: { n: 0.4, s: 0, e: 0.45, w: 0.35 }, gutters: true },
    // covered deck: low-slope shed on six posts, wood soffit
    { id: 'roof-deck', kind: 'shed', x: 9.15, z: -4.84, w: 6.45, d: 3.45, eave: 2.7, ridge: 2.9, dir: 'n',
      overhang: { n: 0.35, s: 0, e: 0, w: 0.35 }, thickness: 0.18, soffit: 'wood', gutters: true,
      postSize: 0.12,
      posts: [[6.17, -6.34], [9.15, -6.34], [12.17, -6.34], [6.17, -3.23], [9.15, -3.23], [12.17, -3.23]] },
  ],
  platforms: [
    { id: 'deck', poly: [[5.92, -3.12], [5.92, -6.57], [12.40, -6.57], [12.40, -3.12]], top: E - 0.02, material: 'deck', skirt: 'deck',
      stairs: [{ from: [7.55, -6.57], to: [7.55, -7.32], width: 1.2 }] },
    { id: 'landing', poly: [[9.77, 3.20], [9.77, 4.48], [11.15, 4.48], [11.15, 3.20]], top: E - 0.03, material: 'concrete',
      stairs: [{ from: [10.46, 4.48], to: [10.46, 5.23], width: 1.4 }] },
  ],
  furniture: laStyledFurniture(LA_DEFAULT_STYLE),
  lights: [
    { id: 'sc-entry', kind: 'sconce', pos: [9.87, 2.15, 3.22], intensity: 1.2 },
    { id: 'sc-gar-w', kind: 'sconce', pos: [0.28, 2.33, 3.47] },
    { id: 'sc-gar-e', kind: 'sconce', pos: [3.20, 2.33, 3.47] },
    { id: 'sc-deck', kind: 'sconce', pos: [12.38, 2.2, -3.39], rot: -90 },
    { id: 'dl-great-1', kind: 'downlight', pos: [5.8, 3.73, 1.3], interior: true },
    { id: 'dl-great-2', kind: 'downlight', pos: [8.6, 3.42, -1.15], interior: true },
    { id: 'dl-hall', kind: 'downlight', pos: [12.5, 3.12, -0.16], interior: true },
    { id: 'dl-bath', kind: 'downlight', pos: [14.75, 3.12, -0.55], interior: true },
    { id: 'dl-bed', kind: 'downlight', pos: [13.5, 3.12, 1.9], interior: true },
    { id: 'dl-master', kind: 'downlight', pos: [14, 2.87, -3.9], interior: true },
    { id: 'dl-closet', kind: 'downlight', pos: [11.92, 2.87, -2.13], interior: true },
    { id: 'dl-garage', kind: 'downlight', pos: [1.72, 2.85, 0], interior: true },
  ],
  views: [
    { id: 'hero', name: 'Street View', mode: 'orbit', pos: [15.95, 3.12, 14.10], target: [7.70, 1.73, 0.86], fov: 53, fitHouseInPortrait: true },
    { id: 'front', name: 'Front', mode: 'orbit', pos: [5, 4, 23], target: [8, 2, 1], fov: 47, fitHouseInPortrait: true },
    { id: 'deckview', name: 'Garden & Deck', mode: 'orbit', pos: [2, 4, -13], target: [9.4, 1.65, -4.6], fov: 51 },
    { id: 'aerial', name: 'Site & Roof', mode: 'orbit', pos: [22, 28, 25], target: [7.5, 0.25, 0], fov: 44 },
    interiorView('great', 'Living Room', [10.86, -2.32, 8.45, 1.03, 50, 0.10],
      [10.57, -2.12, 8.39, 0.72, 61, 0.008], 1.32, 1.25),
    interiorView('kitchen', 'Kitchen', [8.86, -0.48, 4.66, 0.85, 50, 0.105],
      [7.24, 2.39, 4.55, 0.61, 56, 0.015]),
    interiorView('galley', 'Galley', [4.78, -2.58, 4.60, 1.35, 49, 0.11],
      [4.96, -1.86, 4.08, 0.85, 52, -0.025]),
    interiorView('dining', 'Dining', [6.82, 0.34, 7.40, -2.32, 49, 0.07],
      [6.88, -0.24, 7.37, -2.29, 56, 0.015]),
    { id: 'hall', name: 'Hall', mode: 'walk', pos: [11.14, E + 1.55, 0.30], target: [12.26, E + 1.29, -0.81], fov: 57 },
    interiorView('master', 'Primary Suite', [13.16, -2.04, 14.14, -4.98, 50, 0.165],
      [13.23, -2.03, 14.26, -4.98, 63, 0.105]),
    { id: 'closet', name: 'Primary Closet', mode: 'walk', pos: [13.20, E + 1.60, -2.09], target: [11.50, E + 1.22, -2.09], fov: 61 },
    interiorView('bedroom', 'Bedroom', [11.84, 1.32, 14.57, 2.24, 49, 0.085],
      [11.88, 1.39, 14.47, 2.19, 61, 0.045]),
    interiorView('bath', 'Bath', [14.11, 0.55, 15.24, -0.54, 54, -0.045],
      [14.73, 0.67, 15.318, -0.139, 69, 0.01], 1.36),
    interiorView('vanity', 'Vanity Detail', [14.15, 0.47, 15.27, 0.17, 49, -0.06],
      [14.15, 0.47, 15.27, 0.19, 61, -0.025], 1.36),
    interiorView('garage', 'Garage', [3.05, 2.90, 0.70, -2.20, 54, 0.015],
      [1.65, -0.47, 0.37, -1.79, 48, -0.025], 1.40),
    interiorView('deckwalk', 'Covered Deck', [11.55, -5.53, 8.68, -5.25, 57, 0.025],
      [10.98, -5.57, 8.82, -5.41, 54, 0.015], 1.35),
  ],
}
