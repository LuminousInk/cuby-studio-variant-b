import type { HomeSpec, V2 } from '../spec'
import { listingView } from './listingView'
import { LA_DEFAULT_STYLE, laStyledFurniture } from './laRebuildStyles'
import { LA_REBUILD_PLAN_REVISION } from './planRevisions'

// Traced from CUBY – House for LA Rebuild Program, sheet 1.
// +x east, +z toward the street. Exterior dimensions are to the outside faces.
// Roof heights, sill heights and materials are visualization assumptions.
const E = 0.45 // finished floor elevation

const imperial = (feet: number, inches = 0) => (feet * 12 + inches) * 0.0254
const exteriorWidth = imperial(51, 7)
const south = 3.2
const north = south - imperial(30, 8)
const outerWall = 0.27
const partition = 0.20
const garageWall = 0.13
const garageFrontWall = 0.0986 // Front and rear walls account for the nine-inch difference in the garage depth callouts.

const garageEdge = imperial(11, 2)
const sharedWall = garageEdge + outerWall / 2
const east = exteriorWidth - outerWall / 2
const front = south - outerWall / 2
const back = south - 2 * outerWall - imperial(19) + outerWall / 2
const rear = north + outerWall / 2
const garageNorth = back - garageWall / 2
const garageSouth = garageNorth + imperial(21, 8)
const garageFront = garageSouth - garageFrontWall / 2
const westBedroom = sharedWall + outerWall / 2 + imperial(24, 11) + partition / 2
const northBedroom = south - outerWall - imperial(6, 7) - partition / 2
const northHall = northBedroom - partition - imperial(5, 11)
const westBath = exteriorWidth - outerWall - imperial(4, 7) - partition / 2
const northBath = northBedroom - partition - imperial(8, 6)
const westMasterEdge = exteriorWidth - imperial(10, 11)
const westMaster = westMasterEdge + outerWall / 2
const deckWest = westMasterEdge - imperial(21, 2)
const deckSouth = back - outerWall / 2
const deckNorth = deckSouth - imperial(11, 4)
const deckMiddle = (deckWest + westMasterEdge) / 2
const deckPosts: V2[] = [deckNorth + 0.23, deckSouth - 0.23].flatMap((z) =>
  [deckWest + 0.23, deckMiddle, westMasterEdge - 0.23].map((x): V2 => [x, z]))
const entryX = 10.56
const entryWidth = 1.0
const interiorView = (id: string, name: string, desktop: Parameters<typeof listingView>[3],
  phone: Parameters<typeof listingView>[4], eyeHeight = 1.32, phoneEyeHeight = eyeHeight) =>
  listingView(id, name, E, desktop, phone, eyeHeight, phoneEyeHeight)

export const laRebuild: HomeSpec = {
  id: 'la-rebuild',
  planRevision: LA_REBUILD_PLAN_REVISION,
  interiorStyles: 'la-rebuild',
  name: 'LA Rebuild',
  collection: 'Pacific Palisades',
  tagline: 'Fire-resilient rebuild, 2 bed + garage',
  description: 'A two-bedroom Palisades rebuild with a galley kitchen, vaulted living room, attached garage, and a six-post covered deck off the primary suite.',
  facts: {
    beds: 2, baths: 1, sqft: 950, width: "51'7\"", depth: "30'8\"", stories: 1,
    extra: ['Attached garage 225 SF clear', 'Covered deck 240 SF'],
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
      { id: 'drive', pts: [[1.68, garageSouth], [1.68, 12.8]], width: 3.53, kind: 'drive' },
      { id: 'walk', pts: [[entryX, 5.23], [entryX, 7.75], [9.82, 8.48], [3.42, 8.48]], width: 1.24, kind: 'pavers' },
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
    id: 'main', name: 'Main level', elevation: E, ceiling: 2.7, preserveWallThickness: true,
    corners: {
      garageFrontLeft: [garageWall / 2, garageFront], garageFrontRight: [garageEdge - garageWall / 2, garageFront],
      garageReturn: [garageEdge - garageWall / 2, front],
      garageBackLeft: [garageWall / 2, back], garageBackRight: [sharedWall, back],
      frontLeft: [sharedWall, front], frontHall: [westBedroom, front], frontRight: [east, front],
      eastBedroom: [east, northBedroom], eastBath: [east, northBath], eastGrid: [east, back],
      rearRight: [east, rear], rearPrimary: [westMaster, rear], deckCorner: [westMaster, back],
      greatBack: [westBedroom, back], hallNorth: [westBedroom, northHall], hallSouth: [westBedroom, northBedroom],
      closetMouth: [westMaster, northHall], bathDoorNorth: [westBath, northHall],
      bathNorth: [westBath, northBath], bathSouth: [westBath, northBedroom],
    },
    columns: [
      ...[garageFront - 0.015, back - 0.02].flatMap((z) =>
        [0.085, garageEdge - 0.18].map((x) => ({ at: [x, z] as V2, size: 0.105 }))),
      ...[front - 0.025, back + 0.025].flatMap((z) =>
        [sharedWall + 0.025, 6.57, 9.57, westMaster + 0.035, east - 0.025].map((x) => ({ at: [x, z] as V2, size: 0.16 }))),
      ...[westMaster + 0.035, east - 0.025].map((x) => ({ at: [x, rear + 0.025] as V2, size: 0.16 })),
    ],
    dimensions: [
      { a: [0, garageSouth], b: [exteriorWidth, garageSouth], offset: -1.05 },
      { a: [exteriorWidth, south], b: [exteriorWidth, north], offset: -0.85 },
      { a: [0, garageSouth], b: [garageEdge, garageSouth], offset: -0.43 },
      { a: [0, garageNorth], b: [0, garageSouth], offset: -0.55 },
      { a: [deckWest, deckNorth], b: [westMasterEdge, deckNorth], offset: 0.55 },
      { a: [deckWest, deckNorth], b: [deckWest, deckSouth], offset: -0.48 },
    ],
    walls: [
      { id: 'w-gar-front', a: 'garageFrontLeft', b: 'garageFrontRight', outside: 'right', cladding: 'board', thickness: garageFrontWall, openings: [
        { id: 'gar-door', kind: 'garage', at: 1.61, width: 2.74, sill: 0, head: 2.28 },
      ] },
      { id: 'w-gar-return', a: 'garageFrontRight', b: 'garageReturn', outside: 'right', cladding: 'stucco', thickness: garageWall,
        top: E + 2.9 },
      { id: 'w-gar-step', a: 'garageReturn', b: 'frontLeft', outside: 'right', cladding: 'stucco', thickness: outerWall,
        top: E + 2.9 },
      { id: 'w-front-a', a: 'frontLeft', b: 'frontHall', outside: 'right', cladding: 'stucco', thickness: outerWall, openings: [
        { id: 'k-win', kind: 'window', at: 4.58 - sharedWall, width: 1.00, sill: 1.10, head: 2.30 },
        { id: 'l-win-a', kind: 'window', at: 8.06 - sharedWall, width: 1.98, sill: 0.58, head: 2.35, panes: 2 },
        { id: 'entry', kind: 'door', at: entryX - sharedWall, width: entryWidth, sill: 0, head: 2.15, swing: 'out', canopy: true },
      ] },
      { id: 'w-front-bed', a: 'frontHall', b: 'frontRight', outside: 'right', cladding: 'stucco', thickness: outerWall, openings: [
        { id: 'bed-win', kind: 'window', at: 14.06 - westBedroom, width: 2.00, sill: 0.83, head: 2.35, panes: 2 },
      ] },
      ...[
        ['w-east-bed', 'frontRight', 'eastBedroom'],
        ['w-east-bath', 'eastBedroom', 'eastBath'],
        ['w-east-master', 'eastBath', 'eastGrid'],
        ['w-east-master-north', 'eastGrid', 'rearRight'],
      ].map(([id, a, b]) => ({ id, a, b, outside: 'right' as const, cladding: 'stucco' as const, thickness: outerWall })),
      { id: 'w-master-back', a: 'rearRight', b: 'rearPrimary', outside: 'right', cladding: 'stucco', thickness: outerWall, openings: [
        { id: 'm-back-win', kind: 'window', at: east - 14.09, width: 1.98, sill: 0.84, head: 2.25, panes: 2 },
      ] },
      { id: 'w-master-west', a: 'rearPrimary', b: 'deckCorner', outside: 'right', cladding: 'stucco', thickness: outerWall, openings: [
        { id: 'm-slider', kind: 'slider', at: -4.48 - rear, width: 2.01, sill: 0, head: 2.20, panes: 2 },
      ] },
      { id: 'w-back-closet', a: 'deckCorner', b: 'greatBack', outside: 'right', cladding: 'stucco', thickness: outerWall },
      { id: 'w-back-living', a: 'greatBack', b: 'garageBackRight', outside: 'right', cladding: 'stucco', thickness: outerWall },
      { id: 'w-back-garage', a: 'garageBackRight', b: 'garageBackLeft', outside: 'right', cladding: 'stucco', thickness: garageWall },
      { id: 'w-west-garage', a: 'garageBackLeft', b: 'garageFrontLeft', outside: 'right', cladding: 'stucco', thickness: garageWall },
      { id: 'i-garage', a: 'frontLeft', b: 'garageBackRight', thickness: outerWall, outside: 'left', cladding: 'stucco', claddingFrom: 3.23, openings: [
        { id: 'man-door', kind: 'door', at: front + 1.96, width: 1.00, sill: 0, head: 2.10, interior: true, hinge: 'end', swing: 'out' },
      ] },
      { id: 'i-closet-west', a: 'greatBack', b: 'hallNorth', thickness: partition },
      { id: 'i-great-hall', a: 'hallNorth', b: 'hallSouth', thickness: partition, openings: [
        { id: 'hall-passage', kind: 'opening', at: (northBedroom - northHall) / 2, width: imperial(5, 11), sill: 0, head: 2.70 },
      ] },
      { id: 'i-bed-west', a: 'hallSouth', b: 'frontHall', thickness: partition },
      { id: 'i-closet-hall', a: 'hallNorth', b: 'closetMouth', thickness: partition },
      { id: 'i-primary-hall', a: 'closetMouth', b: 'bathDoorNorth', thickness: partition, openings: [
        { id: 'd-master', kind: 'door', at: 0.70, width: 0.86, sill: 0, head: 2.10, swing: 'out' },
      ] },
      { id: 'i-closet', a: 'deckCorner', b: 'closetMouth', thickness: 0.14, openings: [
        { id: 'closet-opening', kind: 'door', at: 0.99, width: 0.85, sill: 0, head: 2.10, swing: 'in' },
      ] },
      { id: 'i-bath-north', a: 'bathNorth', b: 'eastBath', thickness: partition },
      { id: 'i-bath-upper', a: 'bathDoorNorth', b: 'bathNorth', thickness: partition },
      { id: 'i-bath-west', a: 'bathSouth', b: 'bathDoorNorth', thickness: partition, openings: [
        { id: 'd-bath', kind: 'door', at: 0.66, width: 0.85, sill: 0, head: 2.10 },
      ] },
      { id: 'i-bed-hall', a: 'bathSouth', b: 'hallSouth', thickness: partition, openings: [
        { id: 'd-bed', kind: 'door', at: westBath - westBedroom - 0.72, width: 0.96, sill: 0, head: 2.10, hinge: 'end', swing: 'in' },
      ] },
      { id: 'i-bed-bath', a: 'eastBedroom', b: 'bathSouth', thickness: partition },
    ],
    rooms: [
      { id: 'garage', name: 'Garage', kind: 'garage', poly: ['garageFrontLeft', 'garageFrontRight', 'garageReturn', 'frontLeft', 'garageBackRight', 'garageBackLeft'], floor: 'concrete', ceilingHeight: 2.43 },
      { id: 'great', name: 'Kitchen & Living', kind: 'living', poly: ['frontLeft', 'frontHall', 'hallSouth', 'hallNorth', 'greatBack', 'garageBackRight'], ceiling: 'vault' },
      { id: 'hall', name: 'Hall', kind: 'hall', poly: ['hallSouth', 'bathSouth', 'bathDoorNorth', 'closetMouth', 'hallNorth'] },
      { id: 'bath', name: 'Bath', kind: 'bath', poly: ['bathSouth', 'eastBedroom', 'eastBath', 'bathNorth', 'bathDoorNorth'], floor: 'tile' },
      { id: 'bedroom', name: 'Bedroom', kind: 'bed', poly: ['frontHall', 'frontRight', 'eastBedroom', 'bathSouth', 'hallSouth'] },
      { id: 'master', name: 'Primary Bedroom', kind: 'bed', poly: ['closetMouth', 'bathDoorNorth', 'bathNorth', 'eastBath', 'eastGrid', 'rearRight', 'rearPrimary', 'deckCorner'], ceilingHeight: 2.45 },
      { id: 'closet', name: 'Primary Closet', kind: 'closet', poly: ['hallNorth', 'closetMouth', 'deckCorner', 'greatBack'], ceilingHeight: 2.45 },
    ],
  }],
  roofDetails: {
    'roof-main': { services: [{ kind: 'vent', at: [-2.4, -1.1] }, { kind: 'vent', at: [2.5, 0.45] }, { kind: 'condenser', at: [3.6, -1.9] }] },
  },
  roofs: [
    { id: 'roof-main', kind: 'shed', x: (garageEdge + exteriorWidth) / 2, z: (deckSouth + south) / 2,
      w: exteriorWidth - garageEdge, d: south - deckSouth, eave: E + 3.0, ridge: E + 3.9, dir: 'n',
      overhang: { n: 0.3, s: 0.55, e: 0.45, w: 0 }, soffit: 'white', gutters: true },
    { id: 'roof-garage', kind: 'shed', x: sharedWall / 2, z: (garageNorth + garageSouth) / 2,
      w: sharedWall, d: garageSouth - garageNorth, eave: E + 2.55, ridge: E + 2.9, dir: 'n',
      overhang: { n: 0.45, s: 0.45, e: 0, w: 0.45 }, soffit: 'white', gutters: true },
    { id: 'roof-master', kind: 'shed', x: (westMasterEdge + exteriorWidth) / 2, z: (north + deckSouth) / 2,
      w: exteriorWidth - westMasterEdge, d: deckSouth - north, eave: 3.09, ridge: 3.30, dir: 'n',
      overhang: { n: 0.4, s: 0.12, e: 0.45, w: 0 }, gutters: true },
    { id: 'roof-deck', kind: 'shed', x: deckMiddle, z: (deckSouth + deckNorth) / 2,
      w: westMasterEdge - deckWest, d: deckSouth - deckNorth, eave: 2.70, ridge: 2.90, dir: 'n',
      overhang: { n: 0, s: 0, e: 0, w: 0 }, thickness: 0.18, soffit: 'wood', gutters: true, postSize: 0.12, posts: deckPosts },
  ],
  platforms: [
    { id: 'deck', poly: [[deckWest, deckSouth], [deckWest, deckNorth], [westMasterEdge, deckNorth], [westMasterEdge, deckSouth]],
      top: E - 0.02, material: 'deck', skirt: 'deck' },
    { id: 'landing', poly: [[entryX - 0.69, south], [entryX - 0.69, 4.48], [entryX + 0.69, 4.48], [entryX + 0.69, south]],
      top: E - 0.03, material: 'concrete',
      stairs: [{ from: [entryX, 4.48], to: [entryX, 5.23], width: 1.4 }] },
  ],
  furniture: laStyledFurniture(LA_DEFAULT_STYLE),
  lights: [
    { id: 'sc-entry', kind: 'sconce', pos: [entryX - 0.68, 2.15, south + 0.02], intensity: 1.2 },
    { id: 'sc-gar-w', kind: 'sconce', pos: [0.23, 2.33, garageSouth + 0.02] },
    { id: 'sc-gar-e', kind: 'sconce', pos: [3.19, 2.33, garageSouth + 0.02] },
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
    interiorView('hall', 'Hall', [11.61, 0.47, 13.48, -0.50, 54, 0.06],
      [11.93, 0.46, 13.33, -0.53, 60, 0.04], 1.38),
    interiorView('master', 'Primary Bedroom', [13.18, -2.72, 14.36, -5.05, 52, 0.135],
      [13.16, -2.66, 14.32, -5.18, 62, 0.09]),
    interiorView('closet', 'Primary Closet', [11.97, -1.45, 11.97, -2.69, 49, 0.04],
      [11.96, -1.48, 11.97, -2.69, 50, 0.035], 1.45),
    interiorView('bedroom', 'Bedroom', [11.84, 1.32, 14.57, 2.24, 49, 0.085],
      [11.88, 1.39, 14.47, 2.19, 61, 0.045]),
    interiorView('bath', 'Bath', [14.23, 0.51, 15.25, -0.22, 57, -0.045],
      [14.21, 0.61, 15.35, 0.43, 48, -0.07], 1.36),
    interiorView('vanity', 'Vanity Detail', [14.15, 0.47, 15.27, 0.17, 49, -0.06],
      [14.15, 0.47, 15.27, 0.19, 61, -0.025], 1.36),
    interiorView('garage', 'Garage', [3.05, 2.90, 0.70, -2.20, 54, 0.015],
      [1.65, -0.47, 0.37, -1.79, 48, -0.025], 1.40),
    interiorView('deckwalk', 'Covered Deck', [11.55, -5.53, 8.68, -5.25, 57, 0.025],
      [11.48, -5.66, 8.51, -5.34, 56, 0.015], 1.35),
  ],
}
