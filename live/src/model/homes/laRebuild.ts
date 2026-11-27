import type { HomeSpec } from '../spec'

// LA Rebuild — a fire-resilient coastal-modern rebuild: white stucco volumes with a
// smoked-oak board entry accent, charcoal standing-seam shed roofs, an attached garage
// on the left, a galley kitchen + vaulted great room, two bedrooms with a back-right
// master bump-out, and a covered deck with six posts.
//
// Plan (metres): +x right/east, +z toward the street/front. Front wall at z = 3.2.
// Overall 51'7" (15.74) wide; front block 21'8" (6.60) deep; master bump-out takes the
// right 10'11" (3.33) back to a total depth of 30'8" (9.35). Floor at E = 0.45.

const E = 0.45 // finished floor elevation

export const laRebuild: HomeSpec = {
  id: 'la-rebuild',
  name: 'LA Rebuild',
  collection: 'Pacific Palisades',
  tagline: 'Fire-resilient rebuild, 2 bed + garage',
  description: 'A non-combustible rebuild in smooth white stucco and charcoal steel: galley kitchen, vaulted great room, attached garage, and a covered deck off the master.',
  facts: {
    beds: 2, baths: 1, sqft: 975, width: "51'7\"", depth: "30'8\"", stories: 1,
    extra: ['Attached garage 230 SF', 'Covered deck 240 SF'],
  },
  finishOptions: ['stucco', 'siding', 'roof', 'trim', 'frames', 'door', 'interior'],
  finishes: {
    siding: 'smoked-oak', metal: 'charcoal', stucco: 'chalk', roof: 'charcoal',
    trim: 'black', frames: 'black', door: 'oak', interior: 'light-oak',
  },
  plinth: 0.3,
  site: {
    climate: 'palisades',
    sky: 'golden',
    sunAzimuth: 55,
    sunElevation: 16,
    ground: 'lawn',
    slope: { toward: 142, grade: 0.3 },
    ocean: true,
    mounds: [{ x: 6, z: 0, rx: 17, rz: 11, h: 0.22 }],
    beds: [
      { id: 'bed-front-left', poly: [[-2.6, 3.4], [-2.6, 8.0], [-0.2, 8.0], [-0.2, 3.4]], ground: 'pebbles', density: 0.5, plants: ['agave', 'succulent', 'grassPlume', 'lavender', 'aloe'], rocks: 3 },
      { id: 'bed-front-entry', poly: [[3.6, 3.4], [3.6, 5.4], [8.1, 5.4], [8.1, 3.4]], ground: 'pebbles', density: 0.55, plants: ['birdOfParadise', 'succulent', 'grassPlume', 'rosemary'], rocks: 4 },
      { id: 'bed-front-right', poly: [[10.2, 3.4], [10.2, 6.6], [16.8, 6.6], [16.8, 3.4]], ground: 'pebbles', density: 0.55, plants: ['agave', 'aloe', 'succulent', 'grassPlume', 'lavender', 'rosemary'], rocks: 5 },
      { id: 'bed-east-side', poly: [[15.95, 3.4], [15.95, -2.8], [17.8, -3.0], [18.6, -1.8], [18.45, 2.1], [17.9, 3.4]],
        ground: 'gravel', density: 0.56, plants: ['succulent', 'rosemary', 'grassPlume', 'aloe'], rocks: 2 },
      { id: 'bed-back', poly: [[4.5, -7.8], [4.5, -9.8], [13.5, -9.8], [13.5, -7.8]], ground: 'pebbles', density: 0.5, plants: ['aloe', 'agave', 'grassPlume', 'rosemary'], rocks: 4 },
    ],
    paths: [
      { id: 'drive', pts: [[1.7, 3.3], [1.7, 14]], width: 3.4, kind: 'drive' },
      { id: 'walk', pts: [[8.95, 5.15], [8.95, 6.8], [9.9, 9.5], [10.5, 12.5], [9.0, 15.9], [5.4, 17.7], [0.5, 17.7]], width: 0.9, kind: 'pavers' },
    ],
    trees: [
      { species: 'olive', x: 19.5, z: 8.6, scale: 1.0, rot: 30 },
      { species: 'palm', x: -6.4, z: 6.4, scale: 0.95, rot: 120 },
      { species: 'oak', x: 26.2, z: -7.1, scale: 1.0, rot: 60 },
      { species: 'eucalyptus', x: -9, z: -11, scale: 0.9, rot: 140 },
      { species: 'stonePine', x: 16, z: -14, scale: 0.9, rot: 10 },
    ],
    forest: { inner: 28, outer: 110, count: 40, species: ['oak', 'olive', 'stonePine', 'eucalyptus', 'chaparral', 'chaparral', 'chaparral', 'chaparral', 'chaparral'] },
    rocks: [
      { x: -3.5, z: 8.0, r: 1.2, n: 4 },
      { x: 17.8, z: -0.4, r: 0.64, n: 3 },
      { x: 2.0, z: -10.5, r: 1.4, n: 4 },
    ],
  },
  levels: [
    {
      id: 'main', name: 'Main level', elevation: E, ceiling: 2.8,
      corners: {
        fl: [0, 3.2], gf: [3.40, 3.2],
        fe1: [8.25, 3.2], fe2: [9.65, 3.2], fh: [9.95, 3.2], fh2: [11.75, 3.2],
        fr: [15.74, 3.2], es: [15.74, -2.0], br: [15.74, -6.15],
        bm: [12.41, -6.15], bi: [12.41, -3.40], bj: [9.95, -3.40], be: [8.20, -3.40],
        gb: [3.40, -3.40], bl: [0, -3.40],
        hj1: [9.95, -0.81], hj2: [11.75, -0.81], hj3: [12.41, -0.81],
        bw: [8.20, -0.81], bdm: [11.75, -2.0], mdm: [12.41, -2.0],
      },
      walls: [
        // ---- exterior (front left -> right, right side, back right -> left, left side) ----
        { id: 'w-gar-front', a: 'fl', b: 'gf', outside: 'right', cladding: 'board', openings: [
          { id: 'gar-door', kind: 'garage', at: 1.7, width: 2.6, sill: 0, head: 2.3 },
        ] },
        { id: 'w-front-a', a: 'gf', b: 'fe1', outside: 'right', cladding: 'stucco', openings: [
          { id: 'k-win', kind: 'window', at: 1.2, width: 1.1, sill: 1.1, head: 2.3 },
          { id: 'l-win-a', kind: 'window', at: 2.6, width: 1.3, sill: 0.7, head: 2.35, panes: 2 },
          { id: 'l-win-b', kind: 'window', at: 4.05, width: 1.3, sill: 0.7, head: 2.35, panes: 2 },
        ] },
        { id: 'w-front-entry', a: 'fe1', b: 'fe2', outside: 'right', cladding: 'board', openings: [
          { id: 'entry', kind: 'door', at: 0.7, width: 1.05, sill: 0, head: 2.15, canopy: true },
        ] },
        { id: 'w-front-b', a: 'fe2', b: 'fh', outside: 'right', cladding: 'stucco' },
        { id: 'w-front-hall', a: 'fh', b: 'fh2', outside: 'right', cladding: 'stucco', openings: [
          { id: 'hall-win', kind: 'window', at: 0.9, width: 0.8, sill: 1.5, head: 2.3 },
        ] },
        { id: 'w-front-bed', a: 'fh2', b: 'fr', outside: 'right', cladding: 'stucco', openings: [
          { id: 'bed-win', kind: 'window', at: 2.0, width: 2.6, sill: 0.75, head: 2.35, panes: 3 },
        ] },
        { id: 'w-east-bed', a: 'fr', b: 'es', outside: 'right', cladding: 'stucco', openings: [
          { id: 'bed-east-win', kind: 'window', at: 2.4, width: 1.3, sill: 0.9, head: 2.3, panes: 2 },
        ] },
        { id: 'w-east-master', a: 'es', b: 'br', outside: 'right', cladding: 'stucco', openings: [
          { id: 'm-east-win', kind: 'window', at: 2.0, width: 1.5, sill: 0.8, head: 2.3, panes: 2 },
        ] },
        { id: 'w-master-back', a: 'br', b: 'bm', outside: 'right', cladding: 'stucco', openings: [
          { id: 'm-back-win', kind: 'window', at: 1.3, width: 1.4, sill: 0.9, head: 2.35, panes: 2 },
        ] },
        { id: 'w-master-west', a: 'bm', b: 'bi', outside: 'right', cladding: 'stucco', openings: [
          { id: 'm-slider', kind: 'slider', at: 1.35, width: 1.8, sill: 0, head: 2.2, panes: 2 },
        ] },
        { id: 'w-back-hall', a: 'bi', b: 'bj', outside: 'right', cladding: 'stucco', openings: [
          { id: 'nook-win', kind: 'window', at: 1.2, width: 0.9, sill: 1.5, head: 2.3 },
        ] },
        { id: 'w-back-bath', a: 'bj', b: 'be', outside: 'right', cladding: 'stucco', openings: [
          { id: 'bath-win', kind: 'window', at: 0.7, width: 0.7, sill: 1.6, head: 2.25 },
        ] },
        { id: 'w-back-living', a: 'be', b: 'gb', outside: 'right', cladding: 'stucco', openings: [
          { id: 'deck-slider', kind: 'slider', at: 1.20, width: 2.0, sill: 0, head: 2.25, panes: 2 },
        ] },
        { id: 'w-back-garage', a: 'gb', b: 'bl', outside: 'right', cladding: 'stucco', openings: [
          { id: 'gar-back-win', kind: 'window', at: 1.7, width: 0.9, sill: 1.8, head: 2.4 },
        ] },
        { id: 'w-west-garage', a: 'bl', b: 'fl', outside: 'right', cladding: 'stucco', openings: [
          { id: 'gar-west-win', kind: 'window', at: 4.6, width: 0.9, sill: 1.7, head: 2.4 },
        ] },
        // ---- interior ----
        // garage / house shared wall (clad on the garage side above the garage roof)
        { id: 'i-garage', a: 'gf', b: 'gb', thickness: 0.2, outside: 'left', cladding: 'stucco', claddingFrom: 3.25, openings: [
          { id: 'man-door', kind: 'door', at: 1.2, width: 0.9, sill: 0, head: 2.1 },
        ] },
        { id: 'i-hall-w', a: 'fh', b: 'hj1' },
        { id: 'i-bath-n', a: 'bw', b: 'hj1' },
        { id: 'i-bath-e', a: 'hj1', b: 'bj', openings: [
          { id: 'd-bath', kind: 'door', at: 1.87, width: 0.8, sill: 0, head: 2.1, swing: 'out' },
        ] },
        { id: 'i-bath-w', a: 'bw', b: 'be' },
        { id: 'i-bed-w1', a: 'fh2', b: 'hj2', openings: [
          { id: 'd-bed', kind: 'door', at: 3.0, width: 0.85, sill: 0, head: 2.1 },
        ] },
        { id: 'i-bed-w2', a: 'hj2', b: 'bdm' },
        { id: 'i-hall-ne', a: 'hj2', b: 'hj3' },
        { id: 'i-mst-w1', a: 'hj3', b: 'mdm' },
        { id: 'i-mst-w2', a: 'mdm', b: 'bi', openings: [
          { id: 'd-master', kind: 'door', at: 0.75, width: 0.85, sill: 0, head: 2.1, swing: 'out' },
        ] },
        { id: 'i-bed-mst', a: 'mdm', b: 'es' },
        { id: 'i-bed-s', a: 'bdm', b: 'mdm' },
      ],
      rooms: [
        { id: 'garage', name: 'Garage', kind: 'garage', poly: ['fl', 'gf', 'gb', 'bl'], floor: 'concrete', ceilingHeight: 2.5 },
        { id: 'great', name: 'Great Room', kind: 'living', poly: ['gf', 'fe1', 'fe2', 'fh', 'hj1', 'bw', 'be', 'gb'], ceiling: 'vault' },
        { id: 'hall', name: 'Hall + Dining Nook', kind: 'hall', poly: ['fh', 'fh2', 'hj2', 'hj3', 'bi', 'bj'], floor: 'tile' },
        { id: 'bath', name: 'Bath', kind: 'bath', poly: ['bw', 'hj1', 'bj', 'be'], floor: 'tile' },
        { id: 'bedroom', name: 'Bedroom', kind: 'bed', poly: ['fh2', 'fr', 'es', 'bdm'], accent: '#a39a8b' },
        { id: 'master', name: 'Master Bedroom', kind: 'bed', poly: ['mdm', 'es', 'br', 'bm'], ceilingHeight: 2.45, accent: '#8b9384' },
      ],
    },
  ],
  roofDetails: {
    'roof-main': { services: [{ kind: 'vent', at: [-2.4, -1.1] }, { kind: 'vent', at: [2.5, 0.45] }, { kind: 'condenser', at: [3.6, -1.9] }] },
  },
  roofs: [
    // main house: tall shed, high at the front, low-sloping to the back
    { id: 'roof-main', kind: 'shed', x: 9.57, z: -0.1, w: 12.34, d: 6.6, eave: E + 3.0, ridge: E + 3.9, dir: 'n',
      overhang: { n: 0.5, s: 0.55, e: 0.45, w: 0 }, soffit: 'white', gutters: true },
    // garage: lower shed, no overhang where it meets the house
    { id: 'roof-garage', kind: 'shed', x: 1.7, z: -0.1, w: 3.4, d: 6.6, eave: E + 2.55, ridge: E + 2.9, dir: 'n',
      overhang: { n: 0.45, s: 0.45, e: 0, w: 0.45 }, soffit: 'white', gutters: true },
    // master bump-out: steps down below the main eave
    { id: 'roof-master', kind: 'shed', x: 14.075, z: -4.775, w: 3.33, d: 2.75, eave: 2.95, ridge: 3.15, dir: 'n',
      overhang: { n: 0.4, s: 0, e: 0.45, w: 0.35 }, gutters: true },
    // covered deck: low-slope shed on six posts, wood soffit
    { id: 'roof-deck', kind: 'shed', x: 9.185, z: -5.125, w: 6.45, d: 3.45, eave: 2.7, ridge: 2.9, dir: 'n',
      overhang: { n: 0.35, s: 0, e: 0, w: 0.35 }, thickness: 0.18, soffit: 'wood', gutters: true,
      postSize: 0.12,
      posts: [[6.31, -6.5], [8.27, -6.5], [10.23, -6.5], [12.07, -6.5], [6.31, -5.0], [12.07, -5.0]] },
  ],
  platforms: [
    { id: 'deck', poly: [[5.96, -3.4], [5.96, -6.85], [12.41, -6.85], [12.41, -3.4]], top: E - 0.02, material: 'deck', skirt: 'deck',
      stairs: [{ from: [7.2, -6.85], to: [7.2, -7.55], width: 1.2 }] },
    { id: 'landing', poly: [[8.25, 3.2], [8.25, 4.4], [9.65, 4.4], [9.65, 3.2]], top: E - 0.03, material: 'concrete',
      stairs: [{ from: [8.95, 4.4], to: [8.95, 5.15], width: 1.4 }] },
  ],
  furniture: [
    { id: 'gshelves', type: 'shelving', x: 0.34, z: 0, rot: 90, p: { len: 1.4 } },
    { id: 'krun', type: 'kitchenRun', x: 3.825, z: -0.97, rot: 90, p: { len: 4.5, sinkAt: 1.2, rangeAt: -0.8, uppers: 'cabinets' } },
    { id: 'kisl', type: 'island', x: 5.35, z: -0.75, rot: 90, p: { len: 2.4, seats: 3 } },
    { id: 'ks1', type: 'barStool', x: 6.27, z: -1.15, rot: -90 },
    { id: 'ks2', type: 'barStool', x: 6.27, z: -0.75, rot: -90 },
    { id: 'ks3', type: 'barStool', x: 6.27, z: -0.35, rot: -90 },
    { id: 'kpend1', type: 'pendant', x: 5.35, z: -1.15, y: 'ceiling', p: { style: 'cone', drop: 1.5 } },
    { id: 'kpend2', type: 'pendant', x: 5.35, z: -0.35, y: 'ceiling', p: { style: 'cone', drop: 1.5 } },
    { id: 'dc1', type: 'diningChair', x: 5.66, z: 2.33, rot: 180 },
    { id: 'dc2', type: 'diningChair', x: 5.66, z: 1.21, rot: 0 },
    { id: 'dc3', type: 'diningChair', x: 4.96, z: 2.33, rot: 180 },
    { id: 'dc4', type: 'diningChair', x: 4.96, z: 1.21, rot: 0 },
    { id: 'dpend', type: 'pendant', x: 5.31, z: 1.77, y: 'ceiling', p: { style: 'globe', drop: 1.55, dia: 0.4 } },
    { id: 'lrug', type: 'rug', x: 8.00, z: 1, rot: 90, p: { len: 3, wid: 2.3 } },
    { id: 'lsofa', type: 'sofa', x: 7.23, z: 1.85, rot: 180, p: { style: 'track', len: 2.25, seats: 2, arm: 'slope', fabricFinish: 'linen' } },
    { id: 'lct', type: 'coffeeTable', x: 8.13, z: 0.88, rot: 90, p: { style: 'plinth', shape: 'round', material: 'walnut', len: 0.78, wid: 0.78 } },
    { id: 'llounge', type: 'model:lounge_chair', x: 7.55, z: -0.39, rot: 12 },
    { id: 'lfire', type: 'fireplace', x: 9.701, z: 1, rot: -90, p: { len: 2, h: 2.7 } },
    { id: 'lart', type: 'art', x: 9.86, z: 2.48, y: E + 1.13, rot: -90, p: { w: 0.86, h: 0.81, seed: 5 } },
    { id: 'flamp', type: 'floorLamp', x: 6.56, z: 2.76, rot: 0 },
    { id: 'lplant', type: 'plantPot', x: 9.584, z: -0.474, rot: -90, p: { h: 1.6 } },
    { id: 'dtable2', type: 'diningTable', x: 5.31, z: 1.77, rot: 180, p: { len: 1.4, wid: 0.9 } },
    { id: 'hdesk', type: 'desk', x: 10.72, z: 1.55, rot: 180 },
    { id: 'hchair', type: 'diningChair', x: 10.232, z: 2.751, rot: 180 },
    { id: 'hbench', type: 'bench', x: 11.49, z: -1.315, rot: -90 },
    { id: 'hplant', type: 'plantPot', x: 11.12, z: -2.959, rot: 0, p: { h: 1.4 } },
    { id: 'bbed', type: 'bed', x: 14.07, z: -0.313, rot: 0, p: { size: 'queen' } },
    { id: 'bns1', type: 'nightstand', x: 12.895, z: -1.735, rot: 0, p: { w: 0.45 } },
    { id: 'bns2', type: 'nightstand', x: 15.195, z: -1.735, rot: 0, p: { w: 0.45 } },
    { id: 'blamp1', type: 'tableLamp', x: 12.895, z: -1.775, y: 0.97 },
    { id: 'blamp2', type: 'tableLamp', x: 15.195, z: -1.775, y: 0.97 },
    { id: 'bdresser', type: 'dresser', x: 12.055, z: 2.255, rot: 90 },
    { id: 'brug', type: 'rug', x: 14.07, z: -0.033, rot: 0, p: { len: 2.65, wid: 2 } },
    { id: 'bbench', type: 'bench', x: 14.07, z: 0.986, rot: 0 },
    { id: 'bart', type: 'art', x: 14.07, z: -1.935, y: 1.81, rot: 0, p: { w: 1.4, h: 0.7, seed: 3 } },
    { id: 'bplant', type: 'plantPot', x: 15.315, z: 2.747, rot: 180, p: { h: 1.5 } },
    { id: 'mbed', type: 'bed', x: 14.295, z: -3.687, rot: 180, p: { size: 'queen' } },
    { id: 'mns1', type: 'nightstand', x: 15.405, z: -2.265, rot: 180, p: { w: 0.36 } },
    { id: 'mlamp1', type: 'tableLamp', x: 15.405, z: -2.265, y: 0.97 },
    { id: 'mlamp2', type: 'tableLamp', x: 14.795, z: -5.745, y: 1.23 },
    { id: 'mdresser', type: 'dresser', x: 14.795, z: -5.745, rot: 0 },
    { id: 'mrug', type: 'rug', x: 14.195, z: -4.042, rot: 180, p: { len: 2.65, wid: 2.15 } },
    { id: 'mart', type: 'art', x: 14.295, z: -2.065, y: 1.81, rot: 180, p: { w: 1.5, h: 0.7, seed: 8 } },
    { id: 'bvan', type: 'vanity', x: 8.5, z: -2.78, rot: 90, p: { len: 0.9, depth: 0.45, sinks: 1 } },
    { id: 'btoilet', type: 'toilet', x: 9.54, z: -1.98, rot: -90 },
    { id: 'bshower', type: 'shower', x: 9.075, z: -1.325, rot: 180, p: { w: 1.6, d: 0.9 } },
    { id: 'dsofa', type: 'outdoorSofa', x: 9, z: -6.15, rot: 0, p: { len: 2.1 } },
    { id: 'dchair1', type: 'outdoorChair', x: 8.3, z: -5.05, rot: 90 },
    { id: 'dchair2', type: 'outdoorChair', x: 10.45, z: -5.05, rot: -90 },
    { id: 'durn', type: 'planterUrn', x: 6.85, z: -6.35, rot: 0, p: { h: 0.8, seed: 4 } },
    { id: 'dpot', type: 'plantPot', x: 11.5, z: -6.4, p: { h: 1.1 } },
    { id: 'dlow', type: 'lowPlanter', x: 6.4, z: -4.3 },
    { id: 'furn1', type: 'planterUrn', x: 7.7, z: 4, p: { h: 0.75, seed: 2 } },
    { id: 'fpot1', type: 'plantPot', x: 10.15, z: 4, p: { h: 1.2 } },
    { id: 'fac', type: 'model:aircon', x: -1.05, z: -0.9, rot: 90 },
    { id: 'mplant', type: 'plantPot', x: 12.797, z: -5.747, rot: 0, p: { h: 1.1 } },
  ],
  lights: [
    { id: 'sc-entry-w', kind: 'sconce', pos: [8.3, 2.45, 3.38], color: '#ffd9a0', intensity: 1.4 },
    { id: 'sc-entry-e', kind: 'sconce', pos: [9.6, 2.45, 3.38], color: '#ffd9a0', intensity: 1.4 },
    { id: 'sc-gar-w', kind: 'sconce', pos: [0.25, 2.35, 3.38], intensity: 1.0 },
    { id: 'sc-gar-e', kind: 'sconce', pos: [3.15, 2.35, 3.38], intensity: 1.0 },
    { id: 'sc-deck-m', kind: 'sconce', pos: [12.2, 2.15, -4.8], intensity: 1.1 },
    { id: 'sc-deck-l', kind: 'sconce', pos: [8.6, 2.15, -3.58], intensity: 1.1 },
    { id: 'dl-entry', kind: 'downlight', pos: [8.95, 2.5, 3.6] },
    { id: 'dl-great-1', kind: 'downlight', pos: [5.3, 3.1, 0.6], interior: true },
    { id: 'dl-great-2', kind: 'downlight', pos: [7.7, 3.1, -1.4], interior: true },
    { id: 'dl-hall', kind: 'downlight', pos: [10.85, 3.15, 0.9], interior: true },
    { id: 'dl-nook', kind: 'downlight', pos: [11.3, 3.15, -2.1], interior: true },
    { id: 'dl-bath', kind: 'downlight', pos: [9.25, 2.85, -1.7], interior: true },
    { id: 'dl-bed', kind: 'downlight', pos: [13.6, 3.15, 0.2], interior: true },
    { id: 'dl-master', kind: 'downlight', pos: [14.0, 2.8, -3.4], interior: true },
    { id: 'dl-garage', kind: 'downlight', pos: [1.7, 2.75, 0.0], interior: true },
  ],
  views: [
    { id: 'hero', name: 'Front Right', mode: 'orbit', pos: [15, 1.7, 17.5], target: [7, 2.2, 1.0], fov: 52 },
    { id: 'front', name: 'Front', mode: 'orbit', pos: [3, 5, 30], target: [5, 2, 0], fov: 45 },
    { id: 'deckview', name: 'Covered Deck', mode: 'orbit', pos: [0.5, 2.6, -17], target: [8.5, 1.6, -4.5], fov: 52 },
    { id: 'aerial', name: 'Aerial', mode: 'orbit', pos: [-24, 53, 41], target: [5, -0.8, -1], fov: 44 },
    { id: 'great', name: 'Great Room', mode: 'walk', pos: [6.40, E + 1.62, 0.47], target: [9.0, E + 1.14, 1.04], fov: 67 },
    { id: 'kitchen', name: 'Kitchen', mode: 'walk', pos: [6.5, E + 1.6, 2.4], target: [4.0, E + 0.75, -2.8], fov: 62 },
    { id: 'master', name: 'Master Bedroom', mode: 'walk', pos: [13.6, E + 1.62, -5.28], target: [14.25, E + 1.02, -3.1], fov: 60 },
    { id: 'bedroom', name: 'Bedroom', mode: 'walk', pos: [12.82, E + 1.6, 1.87], target: [14.5, E + 0.75, -1.6], fov: 62 },
    { id: 'deckwalk', name: 'Deck', mode: 'walk', pos: [7.18, E + 1.58, -5.19], target: [9.35, E + 1.15, -5.67], fov: 60 },
  ],
}
