# layout-la-rebuild iter 3 (opencode-go/deepseek-v4.1-flash)

usage: {"input_tokens":48150,"output_tokens":8288,"cache_read_input_tokens":12416,"cache_creation_input_tokens":0,"cost":0,"opencode":{"billing_source":"go","list_cost":0.01223255,"allowance":0.00733953,"tokens":{"input":48150,"output":8288,"reasoning":0,"cache_read":12416,"cache_write_5m":0,"cache_write_1h":0}}}

## response

=== FILE: src/model/homes/laRebuild.ts ===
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
  collection: 'Coastal Modern',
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
    climate: 'coastal',
    sky: 'golden',
    sunAzimuth: 55,
    sunElevation: 16,
    ground: 'gravel',
    mounds: [{ x: 6, z: 0, rx: 17, rz: 11, h: 0.22 }],
    beds: [
      { id: 'bed-front-left', poly: [[-2.6, 3.4], [-2.6, 8.0], [-0.2, 8.0], [-0.2, 3.4]], ground: 'pebbles', density: 0.5, plants: ['searsia', 'succulent', 'grassPlume', 'othonna'], rocks: 3 },
      { id: 'bed-front-entry', poly: [[3.6, 3.4], [3.6, 5.4], [8.1, 5.4], [8.1, 3.4]], ground: 'pebbles', density: 0.55, plants: ['rooibos', 'succulent', 'grassPlume', 'othonna'], rocks: 4 },
      { id: 'bed-front-right', poly: [[10.2, 3.4], [10.2, 6.6], [16.8, 6.6], [16.8, 3.4]], ground: 'pebbles', density: 0.55, plants: ['searsia', 'quiver', 'succulent', 'grassPlume', 'othonna'], rocks: 5 },
      { id: 'bed-east-side', poly: [[15.95, 3.4], [15.95, -2.8], [18.3, -2.8], [18.3, 3.4]], ground: 'gravel', density: 0.4, plants: ['succulent', 'othonna', 'grassPlume'], rocks: 2 },
      { id: 'bed-back', poly: [[4.5, -7.8], [4.5, -9.8], [13.5, -9.8], [13.5, -7.8]], ground: 'pebbles', density: 0.5, plants: ['searsia', 'rooibos', 'grassPlume'], rocks: 4 },
    ],
    paths: [
      { id: 'drive', pts: [[1.7, 3.3], [1.7, 14]], width: 3.4, kind: 'drive' },
      { id: 'walk', pts: [[8.95, 5.2], [8.95, 6.8], [10.0, 9.5], [10.8, 12.5]], width: 0.9, kind: 'pavers' },
    ],
    trees: [
      { species: 'tree_small', x: 17.8, z: 6.0, scale: 1.05, rot: 30 },
      { species: 'tree_small', x: -5.0, z: 5.0, scale: 0.95, rot: 120 },
    ],
    rocks: [
      { x: -3.5, z: 8.0, r: 1.2, n: 4 },
      { x: 17.0, z: 0.0, r: 1.0, n: 3 },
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
        bm: [12.41, -6.15], bi: [12.41, -3.40], bj: [9.95, -3.40], be: [8.55, -3.40],
        gb: [3.40, -3.40], bl: [0, -3.40],
        hj1: [9.95, -0.81], hj2: [11.75, -0.81], hj3: [12.41, -0.81],
        bw: [8.55, -0.81], bdm: [11.75, -2.0], mdm: [12.41, -2.0],
      },
      walls: [
        // ---- exterior (front left -> right, right side, back right -> left, left side) ----
        { id: 'w-gar-front', a: 'fl', b: 'gf', outside: 'right', cladding: 'siding', openings: [
          { id: 'gar-door', kind: 'garage', at: 1.7, width: 2.6, sill: 0, head: 2.3 },
        ] },
        { id: 'w-front-a', a: 'gf', b: 'fe1', outside: 'right', cladding: 'stucco', openings: [
          { id: 'k-win', kind: 'window', at: 1.2, width: 1.1, sill: 1.1, head: 2.3 },
          { id: 'l-win-a', kind: 'window', at: 2.6, width: 1.3, sill: 0.7, head: 2.35, panes: 2 },
          { id: 'l-win-b', kind: 'window', at: 4.05, width: 1.3, sill: 0.7, head: 2.35, panes: 2 },
        ] },
        { id: 'w-front-entry', a: 'fe1', b: 'fe2', outside: 'right', cladding: 'siding', openings: [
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
        // split at 'bi' (wall-join): the west wall of the master stops mid wall 'w-back-hall'
        { id: 'w-master-west-a', a: 'bm', b: 'bi', outside: 'right', cladding: 'stucco', openings: [
          { id: 'm-slider', kind: 'slider', at: 1.35, width: 1.8, sill: 0, head: 2.2, panes: 2 },
        ] },
        { id: 'w-master-west-b', a: 'bi', b: 'bi', outside: 'right', cladding: 'stucco' },
        { id: 'w-back-hall', a: 'bi', b: 'bj', outside: 'right', cladding: 'stucco', openings: [
          { id: 'nook-win', kind: 'window', at: 1.2, width: 0.9, sill: 1.5, head: 2.3 },
        ] },
        { id: 'w-back-bath', a: 'bj', b: 'be', outside: 'right', cladding: 'stucco', openings: [
          { id: 'bath-win', kind: 'window', at: 0.7, width: 0.7, sill: 1.6, head: 2.25 },
        ] },
        { id: 'w-back-living', a: 'be', b: 'gb', outside: 'right', cladding: 'stucco', openings: [
          { id: 'deck-slider', kind: 'slider', at: 1.55, width: 2.0, sill: 0, head: 2.25, panes: 2 },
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
          { id: 'd-bath', kind: 'door', at: 0.55, width: 0.8, sill: 0, head: 2.1, swing: 'out' },
        ] },
        { id: 'i-bath-w', a: 'bw', b: 'be' },
        { id: 'i-bed-w1', a: 'fh2', b: 'hj2', openings: [
          { id: 'd-bed', kind: 'door', at: 3.0, width: 0.85, sill: 0, head: 2.1 },
        ] },
        { id: 'i-bed-w2', a: 'hj2', b: 'bdm' },
        { id: 'i-hall-ne', a: 'hj2', b: 'hj3' },
        { id: 'i-mst-w1', a: 'hj3', b: 'mdm' },
        // thicker to match the exterior master wall it continues (wall-join)
        { id: 'i-mst-w2', a: 'mdm', b: 'bi', thickness: 0.32, openings: [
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
    // garage
    { id: 'gshelves', type: 'shelving', x: 0.34, z: 0.0, rot: 90, p: { len: 1.4 } },
    // galley kitchen — long run along the garage wall + parallel island
    { id: 'krun', type: 'kitchenRun', x: 3.82, z: -0.97, rot: 90, p: { len: 4.5, sinkAt: 1.2, rangeAt: -0.8, uppers: 'cabinets' } },
    { id: 'kisl', type: 'island', x: 5.62, z: -0.75, rot: 90, p: { len: 3.0, seats: 3 } },
    { id: 'ks1', type: 'barStool', x: 6.55, z: -1.55, rot: -90 },
    { id: 'ks2', type: 'barStool', x: 6.55, z: -0.75, rot: -90 },
    { id: 'ks3', type: 'barStool', x: 6.55, z: 0.05, rot: -90 },
    { id: 'kpend1', type: 'pendant', x: 5.62, z: -1.55, y: 'ceiling', p: { style: 'cone', drop: 1.5 } },
    { id: 'kpend2', type: 'pendant', x: 5.62, z: 0.05, y: 'ceiling', p: { style: 'cone', drop: 1.5 } },
    // dining in the kitchen's front bay
    { id: 'dtable', type: 'diningTable', x: 5.2, z: 2.0, p: { len: 1.5, wid: 0.9 } },
    { id: 'dc1', type: 'diningChair', x: 4.8, z: 1.25, rot: 0 },
    { id: 'dc2', type: 'diningChair', x: 5.6, z: 1.25, rot: 0 },
    { id: 'dc3', type: 'diningChair', x: 4.8, z: 2.75, rot: 180 },
    { id: 'dc4', type: 'diningChair', x: 5.6, z: 2.75, rot: 180 },
    { id: 'dpend', type: 'pendant', x: 5.2, z: 2.0, y: 'ceiling', p: { style: 'globe', drop: 1.55, dia: 0.4 } },
    // living end of the great room — fireside, facing the deck slider
    { id: 'lrug', type: 'rug', x: 7.5, z: 0.5, p: { len: 2.4, wid: 2.0 } },
    { id: 'lsofa', type: 'sofa', x: 7.6, z: 1.4, rot: 180, p: { len: 2.6 } },
    { id: 'lct', type: 'coffeeTable', x: 7.6, z: 0.55 },
    { id: 'lchair', type: 'armchair', x: 9.2, z: 0.9, rot: -90 },
    { id: 'llounge', type: 'model:lounge_chair', x: 6.0, z: -2.9, rot: 150 },
    { id: 'lfire', type: 'fireplace', x: 8.32, z: -2.6, rot: -90, p: { len: 2.0, h: 2.7 } },
    { id: 'lart', type: 'art', x: 8.54, z: -1.0, y: 1.55, rot: -90, p: { w: 1.0, h: 0.8, seed: 5 } },
    { id: 'flamp', type: 'floorLamp', x: 9.35, z: 2.6 },
    { id: 'lplant', type: 'plantPot', x: 8.7, z: 2.75, p: { h: 1.6 } },
    // hall + dining nook — desk against the back wall, clear of the bath door
    { id: 'hdesk', type: 'desk', x: 10.55, z: -2.96, p: {} },
    { id: 'hchair', type: 'diningChair', x: 10.55, z: -2.26, rot: 180 },
    { id: 'hbench', type: 'bench', x: 11.4, z: 1.9, rot: -90 },
    { id: 'hplant', type: 'plantPot', x: 10.4, z: 2.6, p: { h: 1.4 } },
    // bedroom (front right) — bed headboard on the south wall between door and window
    { id: 'bbed', type: 'bed', x: 14.3, z: 1.5, rot: 0, p: { size: 'queen' } },
    { id: 'bns1', type: 'nightstand', x: 12.9, z: 3.0, p: { w: 0.45 } },
    { id: 'bns2', type: 'nightstand', x: 15.4, z: 3.0, p: { w: 0.45 } },
    { id: 'blamp1', type: 'tableLamp', x: 12.9, z: 3.0, y: E + 0.52 },
    { id: 'blamp2', type: 'tableLamp', x: 15.4, z: 3.0, y: E + 0.52 },
    { id: 'bdresser', type: 'dresser', x: 12.06, z: 0.8, rot: 90 },
    { id: 'brug', type: 'rug', x: 14.3, z: 0.6, p: { len: 2.4, wid: 2.0 } },
    { id: 'bbench', type: 'bench', x: 14.3, z: 2.6, rot: 0 },
    { id: 'bart', type: 'art', x: 14.3, z: 3.0, y: 1.45, rot: 180, p: { w: 1.4, h: 0.7, seed: 3 } },
    { id: 'bplant', type: 'plantPot', x: 15.4, z: 1.2, p: { h: 1.5 } },
    // master (back-right bump-out) — bed against the south wall clear of slider and door
    { id: 'mbed', type: 'bed', x: 14.4, z: -3.2, rot: 0, p: { size: 'king' } },
    { id: 'mns1', type: 'nightstand', x: 12.95, z: -3.0, p: { w: 0.45 } },
    { id: 'mns2', type: 'nightstand', x: 15.35, z: -3.0, p: { w: 0.45 } },
    { id: 'mlamp1', type: 'tableLamp', x: 12.95, z: -3.0, y: E + 0.52 },
    { id: 'mlamp2', type: 'tableLamp', x: 15.35, z: -3.0, y: E + 0.52 },
    { id: 'mdresser', type: 'dresser', x: 15.42, z: -4.9, rot: -90 },
    { id: 'mrug', type: 'rug', x: 14.3, z: -4.4, p: { len: 2.6, wid: 2.0 } },
    { id: 'mchair', type: 'model:lounge_chair', x: 15.1, z: -5.9, rot: 180 },
    { id: 'mart', type: 'art', x: 14.3, z: -2.16, y: 1.45, rot: 0, p: { w: 1.5, h: 0.7, seed: 8 } },
    // bath — vanity on the north wall, toilet + shower on the west wall clear of the door
    { id: 'bvan', type: 'vanity', x: 9.25, z: -1.1, p: { len: 1.2, sinks: 1, mirror: false } },
    { id: 'btoilet', type: 'toilet', x: 8.9, z: -2.2, rot: 90 },
    { id: 'bshower', type: 'shower', x: 8.95, z: -3.0, rot: 0, p: { w: 0.9, d: 0.6 } },
    // covered deck
    { id: 'dsofa', type: 'outdoorSofa', x: 9.0, z: -6.22, rot: 0, p: { len: 2.1 } },
    { id: 'dtable', type: 'outdoorCoffeeTable', x: 9.0, z: -5.05 },
    { id: 'dchair1', type: 'outdoorChair', x: 7.0, z: -5.0, rot: 90 },
    { id: 'dchair2', type: 'outdoorChair', x: 10.9, z: -5.05, rot: -90 },
    { id: 'durn', type: 'planterUrn', x: 6.5, z: -6.4, p: { h: 0.55, seed: 8 } },
    { id: 'dpot', type: 'plantPot', x: 11.5, z: -6.4, p: { h: 1.1 } },
    { id: 'dlow', type: 'lowPlanter', x: 6.4, z: -4.3 },
    // front entry + utility
    { id: 'furn1', type: 'planterUrn', x: 7.7, z: 4.0, p: { h: 0.75, seed: 2 } },
    { id: 'fpot1', type: 'plantPot', x: 10.15, z: 4.0, p: { h: 1.2 } },
    { id: 'fac', type: 'model:aircon', x: -1.05, z: -0.9, rot: 90 },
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
    { id: 'aerial', name: 'Aerial', mode: 'orbit', pos: [-13, 17, 23], target: [5, 0.8, 0], fov: 45 },
    { id: 'great', name: 'Great Room', mode: 'walk', pos: [6.35, E + 1.6, 1.9], target: [8.6, E + 1.05, -3.0], fov: 62 },
    { id: 'kitchen', name: 'Kitchen', mode: 'walk', pos: [6.5, E + 1.6, 2.4], target: [4.0, E + 0.75, -2.8], fov: 62 },
    { id: 'master', name: 'Master Bedroom', mode: 'walk', pos: [13.1, E + 1.6, -4.9], target: [14.4, E + 0.85, -2.2], fov: 62 },
    { id: 'bedroom', name: 'Bedroom', mode: 'walk', pos: [12.7, E + 1.6, 2.3], target: [14.5, E + 0.75, -1.6], fov: 62 },
    { id: 'deckwalk', name: 'Deck', mode: 'walk', pos: [7.2, E + 1.58, -4.9], target: [10.8, E + 1.15, -3.7], fov: 60 },
  ],
}
=== END FILE ===