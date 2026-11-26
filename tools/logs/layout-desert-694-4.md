# layout-desert-694 iter 4 (opencode-go/deepseek-v4.1-flash)

usage: {"input_tokens":62111,"output_tokens":6810,"cache_read_input_tokens":0,"cache_creation_input_tokens":0,"cost":0,"opencode":{"billing_source":"go","list_cost":0.01340265,"allowance":0.00804159,"tokens":{"input":62111,"output":6810,"reasoning":0,"cache_read":0,"cache_write_5m":0,"cache_write_1h":0}}}

## response

=== FILE: src/model/homes/desertOne.ts ===
import type { HomeSpec } from '../spec'

// Desert Modern 1 — a single mono-pitch roof over a long, low bar:
// travertine-clad walls, a tall west end wall with a wide slider onto a covered side deck,
// a front-right covered deck outside the bedroom, and a galley kitchen with an island.
// Floor at 0.45 m above the desert floor.

const E = 0.45 // finished floor elevation

export const desertOne: HomeSpec = {
  id: 'desert-694',
  name: 'Desert Modern 1',
  collection: 'Desert Modern',
  tagline: 'Wide open living · 1 bed',
  description:
    'One long mono-pitch roof shelters a glassy living wing, a galley kitchen with an island and a quiet bedroom suite, opening onto two covered decks set above the desert floor.',
  facts: {
    beds: 1,
    baths: 1,
    sqft: 694,
    width: "41'",
    depth: "21'",
    stories: 1,
    extra: ['Terraces 234 SF', 'Solar ready'],
  },
  finishOptions: ['siding', 'roof', 'trim', 'frames', 'door', 'interior'],
  finishes: {
    siding: 'natural-cedar',
    metal: 'galvalume',
    stucco: 'sand',
    roof: 'galvalume',
    trim: 'black',
    frames: 'black',
    door: 'oak',
    interior: 'light-oak',
  },
  plinth: 0.42,
  site: {
    climate: 'desert',
    sky: 'golden',
    sunAzimuth: -50,
    sunElevation: 12,
    ground: 'desert',
    mounds: [
      { x: 0, z: 0, rx: 24, rz: 15, h: 0.22 },
      { x: -13.5, z: 7.5, rx: 4.5, rz: 2.4, h: 0.3 },
      { x: 10.5, z: 8.0, rx: 3.8, rz: 2.0, h: 0.26 },
    ],
    beds: [
      {
        id: 'west-bed',
        poly: [[-12.6, -2.8], [-9.8, -2.8], [-9.8, 4.4], [-12.6, 4.4]],
        ground: 'gravel',
        density: 0.55,
        plants: ['quiver', 'rooibos', 'searsia', 'succulent', 'grassPlume'],
        rocks: 6,
      },
      {
        id: 'front-bed',
        poly: [[-4.8, 6.6], [0.4, 6.6], [0.9, 9.8], [-1.4, 11.4], [-4.4, 9.6]],
        ground: 'gravel',
        density: 0.5,
        plants: ['quiver', 'othonna', 'didelta', 'grassPlume', 'succulent', 'searsia'],
        rocks: 7,
      },
      {
        id: 'east-bed',
        poly: [[7.2, 0.2], [10.6, 0.2], [10.6, 4.8], [7.2, 4.8]],
        ground: 'gravel',
        density: 0.5,
        plants: ['rooibos', 'othonna', 'succulent', 'grassPlume', 'didelta'],
        rocks: 5,
      },
      {
        id: 'back-bed',
        poly: [[-6.4, -6.6], [5.2, -6.6], [5.2, -4.4], [-6.4, -4.4]],
        ground: 'gravel',
        density: 0.4,
        plants: ['searsia', 'rooibos', 'grassPlume'],
        rocks: 4,
      },
      {
        id: 'quiver-a',
        poly: [[-8.0, 13.5], [-6.4, 13.2], [-5.8, 14.6], [-7.4, 15.0]],
        ground: 'gravel',
        density: 0.9,
        plants: ['quiver'],
        rocks: 2,
      },
      {
        id: 'quiver-b',
        poly: [[8.5, 11.0], [10.1, 10.8], [10.7, 12.2], [9.1, 12.6]],
        ground: 'gravel',
        density: 0.9,
        plants: ['quiver'],
        rocks: 2,
      },
    ],
    paths: [
      { id: 'front-path', pts: [[3.5, 6.14], [3.6, 8.2], [2.9, 10.4], [2.2, 13.2]], width: 1.15, kind: 'gravel' },
      { id: 'west-path', pts: [[-7.6, 4.04], [-8.4, 6.4], [-9.0, 9.0], [-9.4, 12.0]], width: 0.95, kind: 'gravel' },
    ],
    rocks: [
      { x: -11.2, z: 6.9, r: 1.15, n: 4 },
      { x: 8.8, z: 7.2, r: 1.0, n: 3 },
    ],
  },
  levels: [
    {
      id: 'main',
      name: 'Main level',
      elevation: E,
      ceiling: 2.75,
      corners: {
        // building outline (12.5 x 6.4)
        w_fl: [-6.25, 3.2],
        w_fm: [0.3, 3.2],
        w_fr: [2.5, 3.2],
        e_fr: [6.25, 3.2],
        e_br: [6.25, -3.2],
        e_bm: [2.5, -3.2],
        w_bm: [0.3, -3.2],
        w_br: [-6.25, -3.2],
        // interior junctions
        m_split_w: [0.3, -0.5],
        m_split_e: [2.5, -0.5],
        // west wall cladding change (under the side porch)
        w_wm: [-6.25, -0.4],
      },
      walls: [
        // ---- exterior: front-left -> front-right -> back-right -> back-left -> front-left ----
        {
          id: 'w-fl-front',
          a: 'w_fl',
          b: 'w_fm',
          outside: 'right',
          cladding: 'stone',
          openings: [
            { id: 'liv-win-a', kind: 'window', at: 1.6, width: 1.8, sill: 0.55, head: 2.45, panes: 2, frame: 'black' },
            { id: 'din-win', kind: 'window', at: 4.6, width: 2.4, sill: 0.55, head: 2.45, panes: 2, frame: 'black' },
          ],
        },
        {
          id: 'w-entry-front',
          a: 'w_fm',
          b: 'w_fr',
          outside: 'right',
          cladding: 'siding',
          openings: [
            { id: 'd-front', kind: 'door', at: 1.1, width: 0.95, sill: 0, head: 2.1, swing: 'in', canopy: true, frame: 'black' },
          ],
        },
        {
          id: 'w-bed-front',
          a: 'w_fr',
          b: 'e_fr',
          outside: 'right',
          cladding: 'siding',
          openings: [
            { id: 'bed-slider', kind: 'slider', at: 1.9, width: 2.4, sill: 0, head: 2.35, panes: 2, frame: 'black' },
          ],
        },
        {
          id: 'w-east',
          a: 'e_fr',
          b: 'e_br',
          outside: 'right',
          cladding: 'stone',
          openings: [
            { id: 'bed-win-e1', kind: 'window', at: 2.0, width: 0.75, sill: 0.9, head: 2.6, frame: 'black' },
            { id: 'bed-win-e2', kind: 'window', at: 4.4, width: 0.7, sill: 1.5, head: 2.3, frame: 'black' },
          ],
        },
        // split at m_split_e so 'i-entry-e' does not die in the middle of this wall
        {
          id: 'w-back-bed-a',
          a: 'e_br',
          b: 'e_bm',
          outside: 'right',
          cladding: 'stone',
          openings: [
            { id: 'bed-win-n', kind: 'window', at: 0.6, width: 0.8, sill: 1.1, head: 2.4, frame: 'black' },
          ],
        },
        {
          id: 'w-back-bed-b',
          a: 'e_bm',
          b: 'm_split_e',
          outside: 'right',
          cladding: 'stone',
        },
        {
          id: 'w-back-bath',
          a: 'm_split_e',
          b: 'w_bm',
          outside: 'right',
          cladding: 'stone',
          openings: [
            { id: 'bath-win', kind: 'window', at: 1.1, width: 0.7, sill: 1.7, head: 2.4, frame: 'black' },
          ],
        },
        {
          id: 'w-back-kitchen-a',
          a: 'w_bm',
          b: 'w_br',
          outside: 'right',
          cladding: 'stone',
          openings: [
            { id: 'kit-win', kind: 'window', at: 3.3, width: 2.4, sill: 1.15, head: 2.45, panes: 2, frame: 'black' },
          ],
        },
        {
          id: 'w-west-back',
          a: 'w_br',
          b: 'w_wm',
          outside: 'right',
          cladding: 'stone',
          openings: [
            { id: 'kit-win-w', kind: 'window', at: 1.5, width: 0.8, sill: 1.0, head: 2.5, frame: 'black' },
          ],
        },
        {
          id: 'w-west-front',
          a: 'w_wm',
          b: 'w_fl',
          outside: 'right',
          cladding: 'siding',
          openings: [
            { id: 'liv-slider', kind: 'slider', at: 1.8, width: 3.0, sill: 0, head: 2.5, panes: 3, frame: 'black' },
          ],
        },
        // ---- interior ----
        { id: 'i-bath-w', a: 'w_bm', b: 'm_split_w', thickness: 0.12 },
        {
          id: 'i-entry-w',
          a: 'm_split_w',
          b: 'w_fm',
          thickness: 0.12,
          openings: [{ id: 'o-living', kind: 'opening', at: 1.0, width: 1.6, sill: 0, head: 2.4 }],
        },
        // interior partitions thicken to the exterior 0.32 m so they meet the split
        // exterior wall (w-back-bed-b) without a collinear thickness step
        { id: 'i-bath-e', a: 'e_bm', b: 'm_split_e', thickness: 0.32 },
        {
          id: 'i-entry-e',
          a: 'm_split_e',
          b: 'e_fr',
          thickness: 0.12,
          openings: [{ id: 'd-bed', kind: 'door', at: 2.0, width: 0.9, sill: 0, head: 2.1 }],
        },
        {
          id: 'i-bath-s',
          a: 'm_split_w',
          b: 'm_split_e',
          thickness: 0.12,
          openings: [{ id: 'd-bath', kind: 'door', at: 1.6, width: 0.8, sill: 0, head: 2.1 }],
        },
      ],
      rooms: [
        {
          id: 'living',
          name: 'Living · Kitchen · Dining',
          kind: 'living',
          poly: ['w_fl', 'w_fm', 'w_bm', 'w_br'],
          floor: 'wood',
          ceiling: 'vault',
        },
        {
          id: 'entry',
          name: 'Entry',
          kind: 'entry',
          poly: ['w_fm', 'w_fr', 'm_split_e', 'm_split_w'],
          floor: 'tile',
        },
        {
          id: 'bath',
          name: 'Bath',
          kind: 'bath',
          poly: ['m_split_w', 'm_split_e', 'e_bm', 'w_bm'],
          floor: 'tile',
        },
        {
          id: 'bed',
          name: 'Bedroom',
          kind: 'bed',
          poly: ['w_fr', 'e_fr', 'e_br', 'e_bm'],
          floor: 'carpet',
          accent: '#b98a6a',
        },
      ],
    },
  ],
  roofs: [
    // tall mono-pitch over the whole bar: high at the west end wall, low at the east
    {
      id: 'roof-main',
      kind: 'shed',
      x: 0,
      z: 0,
      w: 12.5,
      d: 6.4,
      eave: E + 2.9,
      ridge: E + 4.4,
      dir: 'e',
      overhang: { n: 0.45, s: 0.45, e: 0.45, w: 0.45 },
      thickness: 0.28,
      fascia: 0.25,
      soffit: 'dark',
      gutters: false,
      solar: { rows: 2, cols: 5, fromTop: 0.5 },
    },
    // front-right covered deck
    {
      id: 'roof-porch-front',
      kind: 'shed',
      x: 3.55,
      z: 4.25,
      w: 5.9,
      d: 2.1,
      eave: E + 2.35,
      ridge: E + 2.55,
      dir: 's',
      overhang: { n: 0, s: 0.3, e: 0.3, w: 0.3 },
      thickness: 0.2,
      fascia: 0.18,
      soffit: 'wood',
      posts: [[1.0, 5.1], [3.55, 5.1], [6.1, 5.1]],
      postSize: 0.12,
      gutters: false,
    },
    // left-side covered deck outside the living room
    {
      id: 'roof-porch-west',
      kind: 'shed',
      x: -7.575,
      z: 1.4,
      w: 2.65,
      d: 3.6,
      eave: E + 2.35,
      ridge: E + 2.55,
      dir: 'w',
      overhang: { n: 0.3, s: 0.3, e: 0, w: 0.3 },
      thickness: 0.2,
      fascia: 0.18,
      soffit: 'wood',
      posts: [[-8.65, 0.0], [-8.65, 1.4], [-8.65, 2.8]],
      postSize: 0.12,
      gutters: false,
    },
  ],
  platforms: [
    {
      id: 'deck-front',
      poly: [[0.6, 3.2], [0.6, 5.3], [6.5, 5.3], [6.5, 3.2]],
      top: E - 0.02,
      material: 'deck',
      skirt: 'deck',
      stairs: [{ from: [3.5, 5.3], to: [3.5, 6.14], width: 1.2, railing: false }],
      railings: [0, 1, 2],
      railingStyle: 'horizontal',
    },
    {
      id: 'deck-west',
      poly: [[-8.9, -0.4], [-8.9, 3.2], [-6.25, 3.2], [-6.25, -0.4]],
      top: E - 0.02,
      material: 'deck',
      skirt: 'deck',
      stairs: [{ from: [-7.6, 3.2], to: [-7.6, 4.04], width: 1.2, railing: false }],
      railings: [0, 1, 3],
      railingStyle: 'horizontal',
    },
  ],
  furniture: [
    // ---- living: sofa back to the east partition, facing the west slider/view ----
    { id: 'rug-living', type: 'rug', x: -4.7, z: 1.55, p: { len: 2.6, wid: 2.4 } },
    { id: 'sofa', type: 'sofa', x: -3.7, z: 1.55, rot: 90, p: { len: 2.0 } },
    { id: 'ctable', type: 'coffeeTable', x: -4.95, z: 1.55, rot: 0, p: { shape: 'oval' } },
    { id: 'lounge', type: 'model:lounge_chair', x: -5.35, z: -0.6, rot: 15 },
    { id: 'flamp', type: 'floorLamp', x: -2.9, z: 2.6 },
    { id: 'plant-living', type: 'plantPot', x: -6.9, z: -1.6, p: { h: 1.6 } },
    { id: 'art-living', type: 'art', x: 0.22, z: 2.5, y: 1.7, rot: -90, p: { w: 1.0, h: 1.2, seed: 6 } },
    // ---- kitchen: run on the back wall under the high window, island 1.1 m in front ----
    { id: 'krun', type: 'kitchenRun', x: -3.6, z: -2.72, rot: 0, p: { len: 3.6, sinkAt: 0.5, rangeAt: -1.1, uppers: 'none' } },
    { id: 'island', type: 'island', x: -3.6, z: -1.0, rot: 0, p: { len: 2.4, seats: 3 } },
    { id: 'stool1', type: 'barStool', x: -4.5, z: -0.25, rot: 180 },
    { id: 'stool2', type: 'barStool', x: -3.6, z: -0.25, rot: 180 },
    { id: 'stool3', type: 'barStool', x: -2.7, z: -0.25, rot: 180 },
    { id: 'pend1', type: 'pendant', x: -4.4, z: -1.0, y: 'ceiling', p: { style: 'dome', drop: 1.3 } },
    { id: 'pend2', type: 'pendant', x: -2.8, z: -1.0, y: 'ceiling', p: { style: 'dome', drop: 1.3 } },
    // ---- dining: pulled off the front wall into the living room, pendant centred above ----
    { id: 'dining', type: 'diningSet', x: -1.75, z: 1.9, rot: 0, p: { len: 1.2, wid: 0.85, chairs: 4 } },
    { id: 'pend3', type: 'pendant', x: -1.75, z: 1.9, y: 'ceiling', p: { style: 'globe', drop: 1.55 } },
    // ---- entry ----
    { id: 'bench-entry', type: 'bench', x: 0.57, z: 2.15, rot: 90 },
    { id: 'plant-entry', type: 'plantPot', x: 2.15, z: 2.6, p: { h: 1.2 } },
    // on the living side of the entry partition, in the solid stretch south of the opening
    { id: 'art-entry', type: 'art', x: 0.45, z: 2.5, y: E + 1.15, rot: -90, p: { w: 0.9, h: 0.6, seed: 11 } },
    // ---- bath: vanity on the west wall, toilet and shower along the back wall (clear of the bath window) ----
    { id: 'vanity', type: 'vanity', x: 0.68, z: -1.55, rot: 90, p: { len: 1.3, sinks: 1 } },
    { id: 'toilet', type: 'toilet', x: 1.0, z: -2.55, rot: 0 },
    { id: 'shower', type: 'shower', x: 1.95, z: -1.3, rot: 180, p: { w: 0.85, d: 0.8 } },
    // ---- bedroom: headboard on the back wall, wardrobe on the west wall by the door ----
    { id: 'bed', type: 'bed', x: 4.2, z: -2.2, rot: 0, p: { size: 'queen' } },
    { id: 'brug', type: 'rug', x: 4.2, z: -1.6, p: { len: 2.4, wid: 3.0 } },
    { id: 'ns1', type: 'nightstand', x: 3.05, z: -2.78, p: { w: 0.5 } },
    { id: 'ns2', type: 'nightstand', x: 5.35, z: -2.78, p: { w: 0.5 } },
    { id: 'lamp1', type: 'tableLamp', x: 3.05, z: -2.78, y: E + 0.52 },
    { id: 'lamp2', type: 'tableLamp', x: 5.35, z: -2.78, y: E + 0.52 },
    { id: 'bward', type: 'wardrobe', x: 2.94, z: 0.15, rot: 90, p: { len: 1.5 } },
    { id: 'bbench', type: 'bench', x: 4.2, z: -0.85, rot: 0 },
    { id: 'bchair', type: 'armchair', x: 5.55, z: 1.55, rot: 180 },
    { id: 'art-bed', type: 'art', x: 4.2, z: -3.02, y: E + 1.45, rot: 0, p: { w: 1.5, h: 0.8, seed: 3 } },
    { id: 'plant-bed', type: 'plantPot', x: 5.9, z: -1.4, p: { h: 1.3 } },
    // ---- front-right covered deck: grouped east of the doorway lane ----
    { id: 'ochair-a', type: 'outdoorChair', x: 3.0, z: 4.7, rot: 0 },
    { id: 'ochair-b', type: 'outdoorChair', x: 4.9, z: 4.7, rot: 0 },
    { id: 'otable', type: 'outdoorCoffeeTable', x: 3.95, z: 4.7, rot: 0 },
    { id: 'urn1', type: 'planterUrn', x: 6.0, z: 4.35, p: { h: 1.05, seed: 2 } },
    { id: 'urn2', type: 'planterUrn', x: 2.2, z: 4.75, p: { h: 0.65, seed: 6 } },
    { id: 'lantern', type: 'outdoorCoffeeTable', x: 1.15, z: 4.15, rot: 0 },
    // ---- left-side covered deck: seating back to the west rail, clear of the slider ----
    { id: 'osofa', type: 'outdoorSofa', x: -8.0, z: 2.4, rot: 90, p: { len: 2.0 } },
    { id: 'otable-w', type: 'outdoorCoffeeTable', x: -7.3, z: 2.0, rot: 90 },
    { id: 'ochair-w', type: 'outdoorChair', x: -8.2, z: 0.35, rot: 200 },
    { id: 'urn3', type: 'planterUrn', x: -7.8, z: 3.3, p: { h: 0.7, seed: 4 } },
    { id: 'planter-w', type: 'planterUrn', x: -8.3, z: -0.45, p: { h: 0.55, seed: 8 } },
  ],
  lights: [
    { id: 'sconce-front-a', kind: 'sconce', pos: [0.62, 2.25, 3.4], interior: false },
    { id: 'sconce-front-b', kind: 'sconce', pos: [2.18, 2.25, 3.4], interior: false },
    { id: 'sconce-west', kind: 'sconce', pos: [-6.45, 2.6, 3.05], interior: false },
    { id: 'dl-kitchen', kind: 'downlight', pos: [-3.6, E + 2.68, -2.6], interior: true },
    { id: 'dl-living', kind: 'downlight', pos: [-4.6, E + 2.68, 1.6], interior: true },
    { id: 'dl-entry', kind: 'downlight', pos: [1.4, E + 2.68, 1.4], interior: true },
    { id: 'dl-bath', kind: 'downlight', pos: [1.4, E + 2.68, -1.9], interior: true },
    { id: 'dl-bed', kind: 'downlight', pos: [4.2, E + 2.68, -0.1], interior: true },
  ],
  views: [
    { id: 'front', name: 'Front', mode: 'orbit', pos: [-11.5, 1.65, 15.5], target: [-1.2, 1.9, 1.5], fov: 50 },
    { id: 'porch', name: 'Porch', mode: 'orbit', pos: [-14.0, 2.1, 8.0], target: [-7.2, 1.5, 1.8], fov: 50 },
    { id: 'aerial', name: 'Aerial', mode: 'orbit', pos: [15, 15, 21], target: [0, 0.8, 0], fov: 45 },
    { id: 'living', name: 'Living', mode: 'walk', pos: [-0.1, E + 1.6, -0.1], target: [-5.4, E + 1.15, 1.7], fov: 65 },
    { id: 'kitchen', name: 'Kitchen', mode: 'walk', pos: [-4.95, E + 1.6, 0.85], target: [-3.4, E + 0.7, -2.9], fov: 62 },
    { id: 'bedroom', name: 'Bedroom', mode: 'walk', pos: [3.15, E + 1.6, 2.35], target: [4.7, E + 0.75, -2.4], fov: 62 },
  ],
}
=== END FILE ===