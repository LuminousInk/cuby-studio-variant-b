# home-desert3 iter 1 (opencode-go/deepseek-v4.1-flash)

usage: {"input_tokens":14592,"output_tokens":99605,"cache_read_input_tokens":0,"cache_creation_input_tokens":0,"cost":0,"opencode":{"billing_source":"go","list_cost":0.0619518,"allowance":0.03717108,"tokens":{"input":14592,"output":99605,"reasoning":90557,"cache_read":0,"cache_write_5m":0,"cache_write_1h":0}}}

## response

=== FILE: src/model/homes/desertThree.ts ===
import type { HomeSpec } from '../spec'

// Desert Modern 3 — compact one-storey desert home (Cuby catalog "House 2").
// 41' x 31' (12.50 m x 9.45 m) on a single shed roof that lifts to the west and drops east,
// sand-plaster volumes with travertine end walls and cedar soffits over the covered terraces.
//
// Plan: left ~45% is the open great room (kitchen along the back wall, island, dining for six,
// living with the media wall on the west). Right ~55% holds the entry, hall bath, bedroom 3 at
// the front-right, bedroom 2 and the primary suite (with en-suite) across the back, off a short hall.
// Floor at 0.45 m above grade.

const E = 0.45 // finished floor elevation

export const desertThree: HomeSpec = {
  id: 'desert-1118',
  name: 'Desert Modern 3',
  collection: 'Desert Modern',
  tagline: '3 bed · 2 bath · solar',
  description:
    'A low desert bar under a single shedding roof: sand-plaster walls, travertine end planes and cedar soffits over two covered terraces. ' +
    'The great room opens the full depth of the west end while three bedrooms tuck behind a short hall to the east.',
  facts: {
    beds: 3,
    baths: 2,
    sqft: 1118,
    width: "41'",
    depth: "31'",
    stories: 1,
    extra: ['Terraces 331 SF', 'Solar'],
  },
  finishOptions: ['stucco', 'siding', 'roof', 'trim', 'frames', 'door', 'interior'],
  finishes: {
    siding: 'natural-cedar',
    metal: 'galvalume',
    stucco: 'sand',
    roof: 'galvalume',
    trim: 'black',
    frames: 'black',
    door: 'black',
    interior: 'walnut',
  },
  plinth: 0.45,
  site: {
    climate: 'desert',
    sky: 'dusk',
    sunAzimuth: 70,
    sunElevation: 6,
    ground: 'desert',
    mounds: [
      { x: 0, z: 0, rx: 17, rz: 11, h: 0.22 }, // house pad
      { x: 3, z: 11, rx: 7, rz: 3.5, h: 0.35 },
      { x: -10, z: -9, rx: 5, rz: 4, h: 0.4 },
    ],
    beds: [
      {
        id: 'front-bed',
        poly: [[-9.6, 4.5], [-1.6, 4.5], [-1.6, 6.6], [-9.6, 6.6]],
        ground: 'gravel',
        density: 0.6,
        plants: ['quiver', 'rooibos', 'searsia', 'succulent', 'grassPlume', 'didelta', 'othonna'],
        rocks: 6,
      },
      {
        id: 'west-bed',
        poly: [[-9.8, 4.2], [-6.6, 4.2], [-6.6, -6.2], [-9.8, -6.2]],
        ground: 'gravel',
        density: 0.45,
        plants: ['quiver', 'searsia', 'othonna', 'succulent'],
        rocks: 4,
      },
      {
        id: 'east-bed',
        poly: [[6.6, 4.4], [10.4, 4.4], [10.4, -5.8], [6.6, -5.8]],
        ground: 'mulch',
        density: 0.5,
        plants: ['quiver', 'rooibos', 'grassPlume', 'didelta'],
        rocks: 5,
      },
      {
        id: 'back-bed',
        poly: [[-1.0, -8.2], [6.6, -8.2], [6.6, -5.6], [-1.0, -5.6]],
        ground: 'mulch',
        density: 0.5,
        plants: ['quiver', 'searsia', 'succulent', 'grassPlume'],
        rocks: 4,
      },
      {
        id: 'porch-bed-west',
        poly: [[-1.8, 7.6], [0.6, 7.6], [0.6, 9.6], [-1.8, 9.6]],
        ground: 'gravel',
        density: 0.55,
        plants: ['grassPlume', 'rooibos', 'succulent'],
        rocks: 2,
      },
      {
        id: 'porch-bed-east',
        poly: [[2.4, 7.6], [6.2, 7.6], [6.2, 9.6], [2.4, 9.6]],
        ground: 'gravel',
        density: 0.55,
        plants: ['quiver', 'searsia', 'grassPlume'],
        rocks: 2,
      },
    ],
    paths: [
      { id: 'entry-path', pts: [[1.5, 14.0], [1.5, 10.5], [1.5, 7.6]], width: 1.4, kind: 'gravel' },
      { id: 'back-path', pts: [[-3.9, -8.6], [-3.9, -10.6], [-6.4, -12.4]], width: 1.0, kind: 'stepping' },
    ],
    trees: [
      { species: 'tree_small', x: -12.5, z: 6.8, scale: 1.2, rot: 30 },
      { species: 'tree_small', x: 9.6, z: 6.4, scale: 1.0, rot: 40 },
      { species: 'tree_small', x: 11.8, z: -3.6, scale: 1.1, rot: 120 },
      { species: 'pine_small', x: -12.2, z: -8.6, scale: 1.0, rot: 200 },
      { species: 'tree_small', x: 3.6, z: 13.2, scale: 0.9, rot: 200 },
      { species: 'pine_small', x: 13.6, z: 1.6, scale: 0.85, rot: 90 },
    ],
    rocks: [
      { x: -8.4, z: 5.6, r: 1.0, n: 3 },
      { x: 8.6, z: -4.4, r: 1.1, n: 3 },
      { x: -8.6, z: -4.0, r: 0.9, n: 2 },
      { x: 4.4, z: 8.6, r: 0.8, n: 2 },
    ],
  },
  levels: [
    {
      id: 'main',
      name: 'Main level',
      elevation: E,
      ceiling: 2.75,
      corners: {
        // ---- exterior ring (front-left -> front-right -> back-right -> back-left) ----
        sw: [-6.25, 4.2],
        f_div: [-1.0, 4.2],
        f_e: [0.6, 4.2],
        f_b: [2.2, 4.2],
        se: [6.25, 4.2],
        z06_e: [6.25, 0.6],
        zm_e: [6.25, -1.4],
        ne: [6.25, -5.25],
        b_pri: [2.4, -5.25],
        b_div: [-1.0, -5.25],
        nw: [-6.25, -5.25],
        // ---- interior junctions ----
        z06_w: [-1.0, 0.6],
        z06_a: [0.6, 0.6],
        z06_b: [2.2, 0.6],
        z06_c: [3.6, 0.6],
        zm_w: [-1.0, -1.4],
        zm_b: [2.4, -1.4],
        zm_c: [3.6, -1.4],
      },
      walls: [
        // ================= EXTERIOR (walked front-left -> front -> right -> back -> left) =================
        {
          id: 'w-front-great',
          a: 'sw',
          b: 'f_div',
          outside: 'right',
          cladding: 'stone',
          openings: [
            { id: 'gw-front', kind: 'window', at: 3.95, width: 1.5, sill: 0.6, head: 2.5, panes: 2 },
          ],
        },
        {
          id: 'w-front-entry',
          a: 'f_div',
          b: 'f_e',
          outside: 'right',
          cladding: 'siding',
          openings: [
            { id: 'd-front', kind: 'door', at: 0.8, width: 1.0, sill: 0, head: 2.1, swing: 'in' },
          ],
        },
        {
          id: 'w-front-bath',
          a: 'f_e',
          b: 'f_b',
          outside: 'right',
          cladding: 'siding',
          openings: [
            { id: 'b2-front', kind: 'window', at: 0.8, width: 0.7, sill: 1.65, head: 2.2 },
          ],
        },
        {
          id: 'w-front-bed3',
          a: 'f_b',
          b: 'se',
          outside: 'right',
          cladding: 'siding',
        },
        {
          id: 'w-east-bed3',
          a: 'se',
          b: 'z06_e',
          outside: 'right',
          cladding: 'stucco',
          openings: [
            { id: 'b3-east', kind: 'window', at: 1.6, width: 1.5, sill: 0.8, head: 2.35, panes: 2 },
          ],
        },
        {
          id: 'w-east-ensuite',
          a: 'z06_e',
          b: 'zm_e',
          outside: 'right',
          cladding: 'stucco',
          openings: [
            { id: 'ens-east', kind: 'window', at: 1.0, width: 0.6, sill: 1.7, head: 2.25 },
          ],
        },
        {
          id: 'w-east-primary',
          a: 'zm_e',
          b: 'ne',
          outside: 'right',
          cladding: 'stone',
          openings: [
            { id: 'pri-east', kind: 'window', at: 1.1, width: 1.3, sill: 0.75, head: 2.35, panes: 2 },
          ],
        },
        {
          id: 'w-back-primary',
          a: 'ne',
          b: 'b_pri',
          outside: 'right',
          cladding: 'stucco',
          openings: [
            { id: 'pri-high', kind: 'window', at: 1.95, width: 1.8, sill: 1.4, head: 2.35, panes: 2 },
          ],
        },
        {
          id: 'w-back-bed2',
          a: 'b_pri',
          b: 'b_div',
          outside: 'right',
          cladding: 'stucco',
          openings: [
            { id: 'b2-back', kind: 'window', at: 1.0, width: 1.6, sill: 0.75, head: 2.35, panes: 2 },
          ],
        },
        {
          id: 'w-back-great',
          a: 'b_div',
          b: 'nw',
          outside: 'right',
          cladding: 'siding',
          openings: [
            { id: 'g-slider', kind: 'slider', at: 4.15, width: 1.7, sill: 0, head: 2.4, panes: 2 },
          ],
        },
        {
          id: 'w-west-great',
          a: 'nw',
          b: 'sw',
          outside: 'right',
          cladding: 'stucco',
          openings: [
            { id: 'gw-west', kind: 'window', at: 5.45, width: 1.5, sill: 0.6, head: 2.5, panes: 2 },
            { id: 'gw-clerestory', kind: 'window', at: 7.8, width: 2.5, sill: 2.6, head: 3.85, panes: 3 },
          ],
        },

        // ================= INTERIOR =================
        // great room / bedroom 2 divider
        { id: 'i-div-bed2', a: 'b_div', b: 'zm_w', thickness: 0.14 },
        // great room / hall — wide cased opening
        {
          id: 'i-div-hall',
          a: 'zm_w',
          b: 'z06_w',
          thickness: 0.14,
          openings: [{ id: 'o-hall', kind: 'opening', at: 1.0, width: 1.6, sill: 0, head: 2.45 }],
        },
        // great room / entry — wide cased opening
        {
          id: 'i-div-entry',
          a: 'z06_w',
          b: 'f_div',
          thickness: 0.14,
          openings: [{ id: 'o-entry', kind: 'opening', at: 1.8, width: 1.4, sill: 0, head: 2.45 }],
        },
        // front band partitions
        { id: 'i-entry-bath', a: 'f_e', b: 'z06_a' },
        { id: 'i-bath-bed3', a: 'f_b', b: 'z06_b' },
        // z = 0.6 line
        {
          id: 'i-fm-entry',
          a: 'z06_w',
          b: 'z06_a',
          openings: [{ id: 'o-entry-hall', kind: 'opening', at: 0.8, width: 1.2, sill: 0, head: 2.45 }],
        },
        {
          id: 'i-fm-bath',
          a: 'z06_a',
          b: 'z06_b',
          openings: [{ id: 'd-bath2', kind: 'door', at: 1.1, width: 0.7, sill: 0, head: 2.1, swing: 'in' }],
        },
        {
          id: 'i-fm-bed3',
          a: 'z06_b',
          b: 'z06_c',
          openings: [{ id: 'd-bed3', kind: 'door', at: 0.6, width: 0.85, sill: 0, head: 2.1, swing: 'in' }],
        },
        { id: 'i-fm-ensuite', a: 'z06_c', b: 'z06_e' },
        // z = -1.4 line
        {
          id: 'i-mb-bed2',
          a: 'zm_w',
          b: 'zm_b',
          openings: [{ id: 'd-bed2', kind: 'door', at: 1.4, width: 0.85, sill: 0, head: 2.1, swing: 'in' }],
        },
        {
          id: 'i-mb-primary',
          a: 'zm_b',
          b: 'zm_c',
          openings: [{ id: 'd-primary', kind: 'door', at: 0.6, width: 0.85, sill: 0, head: 2.1, swing: 'in' }],
        },
        {
          id: 'i-mb-ensuite',
          a: 'zm_c',
          b: 'zm_e',
          openings: [{ id: 'd-ensuite', kind: 'door', at: 2.0, width: 0.8, sill: 0, head: 2.1, swing: 'in' }],
        },
        // back band / middle band partitions
        { id: 'i-bed2-primary', a: 'b_pri', b: 'zm_b' },
        { id: 'i-hall-ensuite', a: 'z06_c', b: 'zm_c' },
      ],
      rooms: [
        {
          id: 'great',
          name: 'Great Room',
          kind: 'living',
          poly: ['sw', 'f_div', 'z06_w', 'zm_w', 'b_div', 'nw'],
          ceiling: 'vault',
        },
        { id: 'entry', name: 'Entry', kind: 'entry', poly: ['f_div', 'f_e', 'z06_a', 'z06_w'] },
        { id: 'bath2', name: 'Bath', kind: 'bath', poly: ['f_e', 'f_b', 'z06_b', 'z06_a'], floor: 'tile' },
        { id: 'bed3', name: 'Bedroom 3', kind: 'bed', poly: ['f_b', 'se', 'z06_e', 'z06_b'], accent: '#9a8f7d' },
        { id: 'hall', name: 'Hall', kind: 'hall', poly: ['z06_w', 'z06_c', 'zm_c', 'zm_w'] },
        { id: 'ensuite', name: 'Primary Bath', kind: 'bath', poly: ['z06_c', 'z06_e', 'zm_e', 'zm_c'], floor: 'tile' },
        { id: 'bed2', name: 'Bedroom 2', kind: 'bed', poly: ['zm_w', 'zm_b', 'b_pri', 'b_div'], accent: '#8f9382' },
        { id: 'primary', name: 'Primary Suite', kind: 'bed', poly: ['zm_b', 'zm_e', 'ne', 'b_pri'], accent: '#a08a74' },
      ],
    },
  ],
  roofs: [
    {
      id: 'roof-main',
      kind: 'shed',
      x: 0,
      z: -0.525,
      w: 12.5,
      d: 9.45,
      eave: E + 3.0,
      ridge: E + 4.6,
      dir: 'e',
      overhang: { n: 0.5, s: 0.5, e: 0.5, w: 0.5 },
      thickness: 0.32,
      fascia: 0.18,
      gutters: true,
      solar: { rows: 2, cols: 6, fromTop: 0.6 },
    },
    {
      id: 'roof-porch',
      kind: 'shed',
      x: 2.625,
      z: 5.45,
      w: 7.25,
      d: 2.5,
      eave: E + 2.3,
      ridge: E + 2.8,
      dir: 's',
      overhang: { n: 0, s: 0.35, e: 0.2, w: 0.2 },
      thickness: 0.2,
      soffit: 'wood',
      posts: [[-0.8, 6.5], [2.6, 6.5], [6.0, 6.5]],
      postSize: 0.12,
    },
    {
      id: 'roof-terrace',
      kind: 'shed',
      x: -3.875,
      z: -6.575,
      w: 4.75,
      d: 2.65,
      eave: E + 2.35,
      ridge: E + 2.9,
      dir: 'n',
      overhang: { n: 0.35, s: 0, e: 0.2, w: 0.2 },
      thickness: 0.2,
      soffit: 'wood',
      posts: [[-6.0, -7.7], [-3.9, -7.7], [-1.8, -7.7]],
      postSize: 0.12,
    },
  ],
  platforms: [
    {
      id: 'front-porch',
      poly: [[-1.0, 4.2], [-1.0, 6.7], [6.25, 6.7], [6.25, 4.2]],
      top: E - 0.02,
      material: 'deck',
      skirt: 'deck',
      stairs: [{ from: [1.5, 6.7], to: [1.5, 7.26], width: 1.6, railing: false }],
      railings: [0, 1, 2],
      railingStyle: 'cable',
    },
    {
      id: 'back-terrace',
      poly: [[-6.25, -5.25], [-1.5, -5.25], [-1.5, -7.9], [-6.25, -7.9]],
      top: E - 0.03,
      material: 'concrete',
      skirt: 'concrete',
      stairs: [{ from: [-3.9, -7.9], to: [-3.9, -8.5], width: 1.4, railing: false }],
      railings: [1, 2, 3],
      railingStyle: 'cable',
    },
  ],
  furniture: [
    // ---------- great room: kitchen (back wall) ----------
    {
      id: 'k-run',
      type: 'kitchenRun',
      x: -2.6,
      z: -4.77,
      rot: 0,
      p: { len: 2.8, sinkAt: 0.2, rangeAt: -0.9, uppers: 'none', fridge: true },
    },
    { id: 'k-island', type: 'island', x: -2.6, z: -3.1, rot: 0, p: { len: 2.4, seats: 3 } },
    { id: 'k-stool1', type: 'barStool', x: -3.4, z: -2.3, rot: 180 },
    { id: 'k-stool2', type: 'barStool', x: -2.6, z: -2.3, rot: 180 },
    { id: 'k-stool3', type: 'barStool', x: -1.8, z: -2.3, rot: 180 },
    { id: 'k-pend1', type: 'pendant', x: -3.2, z: -3.1, y: 'ceiling', p: { style: 'dome', drop: 2.7 } },
    { id: 'k-pend2', type: 'pendant', x: -2.0, z: -3.1, y: 'ceiling', p: { style: 'dome', drop: 2.6 } },

    // ---------- great room: dining ----------
    { id: 'dining', type: 'diningSet', x: -3.6, z: -0.4, rot: 90, p: { len: 1.9, wid: 0.9, chairs: 6 } },
    { id: 'dining-pend', type: 'pendant', x: -3.6, z: -0.4, y: 'ceiling', p: { style: 'globe', drop: 2.5, dia: 0.45 } },

    // ---------- great room: living (media wall on the west) ----------
    { id: 'living-rug', type: 'rug', x: -4.9, z: 2.4, p: { len: 2.4, wid: 2.6 } },
    { id: 'living-sofa', type: 'sofa', x: -3.91, z: 2.4, rot: -90, p: { len: 2.6 } },
    { id: 'living-table', type: 'coffeeTable', x: -5.15, z: 2.4, rot: 90, p: { shape: 'oval' } },
    { id: 'living-media', type: 'mediaConsole', x: -5.88, z: 2.4, rot: 90, p: { tv: true } },
    { id: 'living-art', type: 'art', x: -6.07, z: 2.4, y: 1.5, rot: 90, p: { w: 1.6, h: 1.0, seed: 5 } },
    { id: 'living-chair', type: 'armchair', x: -2.9, z: 3.4, rot: -135 },
    { id: 'living-lamp', type: 'floorLamp', x: -2.6, z: 1.4 },
    { id: 'living-plant1', type: 'plantPot', x: -5.8, z: 0.5, p: { h: 1.6 } },
    { id: 'living-plant2', type: 'plantPot', x: -1.6, z: 3.7, p: { h: 1.1 } },

    // ---------- entry ----------
    { id: 'entry-bench', type: 'bench', x: 0.33, z: 3.15, rot: -90, p: { len: 1.3 } },
    { id: 'entry-art', type: 'art', x: 0.52, z: 1.6, y: 1.4, rot: -90, p: { w: 1.0, h: 1.1, seed: 8 } },
    { id: 'entry-rug', type: 'rug', x: -0.2, z: 2.4, p: { len: 1.2, wid: 1.8 } },

    // ---------- hall ----------
    { id: 'hall-art', type: 'art', x: 3.52, z: -0.4, y: 1.5, rot: -90, p: { w: 1.0, h: 0.8, seed: 11 } },
    { id: 'hall-plant', type: 'plantPot', x: 3.3, z: 0.3, p: { h: 1.0 } },

    // ---------- bath 2 (hall bath) ----------
    { id: 'b2-vanity', type: 'vanity', x: 0.92, z: 2.1, rot: 90, p: { len: 1.2, sinks: 1 } },
    { id: 'b2-toilet', type: 'toilet', x: 0.95, z: 1.01, rot: 0 },
    { id: 'b2-shower', type: 'shower', x: 1.64, z: 3.54, rot: 0, p: { w: 1.0, d: 1.0 } },

    // ---------- primary en-suite ----------
    { id: 'ens-vanity', type: 'vanity', x: 4.4, z: -1.08, rot: 0, p: { len: 1.2, sinks: 1 } },
    { id: 'ens-toilet', type: 'toilet', x: 5.74, z: 0.0, rot: -90 },
    { id: 'ens-shower', type: 'shower', x: 4.16, z: 0.0, rot: 0, p: { w: 1.0, d: 1.0 } },

    // ---------- bedroom 3 (front right) ----------
    { id: 'b3-bed', type: 'bed', x: 4.2, z: 2.94, rot: 180, p: { size: 'queen' } },
    { id: 'b3-ns1', type: 'nightstand', x: 3.0, z: 3.8, rot: 180, p: { w: 0.5 } },
    { id: 'b3-ns2', type: 'nightstand', x: 5.4, z: 3.8, rot: 180, p: { w: 0.5 } },
    { id: 'b3-lamp1', type: 'tableLamp', x: 3.0, z: 3.8, y: E + 0.52 },
    { id: 'b3-lamp2', type: 'tableLamp', x: 5.4, z: 3.8, y: E + 0.52 },
    { id: 'b3-dresser', type: 'dresser', x: 2.5, z: 2.65, rot: 90, p: { len: 1.5 } },
    { id: 'b3-rug', type: 'rug', x: 4.2, z: 2.6, p: { len: 2.2, wid: 1.8 } },
    { id: 'b3-desk', type: 'desk', x: 5.79, z: 1.4, rot: -90 },
    { id: 'b3-art', type: 'art', x: 4.2, z: 4.02, y: 1.6, rot: 180, p: { w: 1.4, h: 0.7, seed: 3 } },
    { id: 'b3-plant', type: 'plantPot', x: 2.5, z: 3.8, p: { h: 0.9 } },

    // ---------- bedroom 2 (back west) ----------
    { id: 'b2-bed', type: 'bed', x: 0.16, z: -3.2, rot: 90, p: { size: 'queen' } },
    { id: 'b2-ns1', type: 'nightstand', x: -0.74, z: -2.07, rot: 90, p: { w: 0.5 } },
    { id: 'b2-ns2', type: 'nightstand', x: -0.74, z: -4.33, rot: 90, p: { w: 0.5 } },
    { id: 'b2-lamp1', type: 'tableLamp', x: -0.74, z: -2.07, y: E + 0.52 },
    { id: 'b2-lamp2', type: 'tableLamp', x: -0.74, z: -4.33, y: E + 0.52 },
    { id: 'b2-dresser', type: 'dresser', x: 2.1, z: -3.2, rot: -90, p: { len: 1.5 } },
    { id: 'b2-rug', type: 'rug', x: 0.6, z: -3.2, p: { len: 2.0, wid: 2.2 } },
    { id: 'b2-art', type: 'art', x: 2.32, z: -3.2, y: 1.5, rot: -90, p: { w: 1.2, h: 0.8, seed: 6 } },

    // ---------- primary suite (back right) ----------
    { id: 'pri-bed', type: 'bed', x: 4.3, z: -3.99, rot: 0, p: { size: 'king' } },
    { id: 'pri-ns1', type: 'nightstand', x: 3.0, z: -4.8, rot: 0, p: { w: 0.5 } },
    { id: 'pri-ns2', type: 'nightstand', x: 5.6, z: -4.8, rot: 0, p: { w: 0.5 } },
    { id: 'pri-lamp1', type: 'tableLamp', x: 3.0, z: -4.8, y: E + 0.52 },
    { id: 'pri-lamp2', type: 'tableLamp', x: 5.6, z: -4.8, y: E + 0.52 },
    { id: 'pri-dresser', type: 'dresser', x: 2.7, z: -2.4, rot: 90, p: { len: 1.5 } },
    { id: 'pri-rug', type: 'rug', x: 4.3, z: -3.4, p: { len: 2.4, wid: 2.0 } },
    { id: 'pri-bench', type: 'bench', x: 4.3, z: -2.65, p: { len: 1.3 } },
    { id: 'pri-art', type: 'art', x: 2.48, z: -4.3, y: 1.5, rot: 90, p: { w: 1.0, h: 0.9, seed: 7 } },
    { id: 'pri-plant', type: 'plantPot', x: 5.8, z: -1.7, p: { h: 1.2 } },

    // ---------- front porch ----------
    { id: 'p-sofa', type: 'outdoorSofa', x: 0.6, z: 4.63, rot: 0, p: { len: 2.1 } },
    { id: 'p-table', type: 'outdoorCoffeeTable', x: 0.6, z: 5.5, rot: 0 },
    { id: 'p-chair1', type: 'outdoorChair', x: 2.5, z: 5.4, rot: -90 },
    { id: 'p-chair2', type: 'outdoorChair', x: -0.4, z: 5.5, rot: 90 },
    { id: 'p-urn1', type: 'planterUrn', x: 5.6, z: 4.75, p: { h: 0.85, seed: 2 } },
    { id: 'p-urn2', type: 'planterUrn', x: 5.6, z: 6.1, p: { h: 0.6, seed: 5 } },
    { id: 'p-bowl', type: 'lowPlanter', x: 2.9, z: 4.6 },
    { id: 'ac-1', type: 'model:aircon', x: 6.7, z: 3.6, rot: -90 },

    // ---------- back terrace ----------
    { id: 't-sofa', type: 'outdoorSofa', x: -3.9, z: -5.68, rot: 180, p: { len: 2.1 } },
    { id: 't-table', type: 'outdoorCoffeeTable', x: -3.9, z: -6.9, rot: 0 },
    { id: 't-chair', type: 'outdoorChair', x: -5.6, z: -6.5, rot: 90 },
    { id: 't-urn', type: 'planterUrn', x: -2.0, z: -7.4, p: { h: 0.7, seed: 9 } },
    { id: 't-plant', type: 'plantPot', x: -5.85, z: -7.5, p: { h: 1.0 } },
  ],
  lights: [
    { id: 'l-sconce-entry', kind: 'sconce', pos: [-0.85, E + 2.1, 4.35], rot: 180, color: '#ffd7a8', intensity: 0.8 },
    { id: 'l-sconce-porch', kind: 'sconce', pos: [5.9, E + 2.1, 4.35], rot: 180, color: '#ffd7a8', intensity: 0.8 },
    { id: 'l-sconce-terrace', kind: 'sconce', pos: [-5.9, E + 2.05, -5.4], rot: 0, color: '#ffd7a8', intensity: 0.8 },
    { id: 'l-porch-down', kind: 'downlight', pos: [2.6, E + 2.25, 5.5], color: '#ffd9b0', intensity: 0.6 },
  ],
  views: [
    { id: 'front', name: 'Front', mode: 'orbit', pos: [3.0, 2.0, 23.0], target: [0.0, 1.8, 2.0], fov: 45 },
    { id: 'terrace', name: 'Terrace', mode: 'orbit', pos: [-12.0, 2.4, 11.0], target: [-3.5, 1.6, 3.5], fov: 50 },
    { id: 'aerial', name: 'Aerial', mode: 'orbit', pos: [16.0, 15.0, 20.0], target: [0.0, 1.0, 0.0], fov: 45 },
    { id: 'great', name: 'Great Room', mode: 'walk', pos: [-1.9, E + 1.6, 2.6], target: [-3.6, E + 1.2, -3.0], fov: 62 },
    { id: 'kitchen', name: 'Kitchen', mode: 'walk', pos: [-2.2, E + 1.6, -0.9], target: [-3.4, E + 1.1, -4.8], fov: 60 },
    { id: 'primary', name: 'Primary', mode: 'walk', pos: [3.1, E + 1.6, -2.2], target: [5.2, E + 1.1, -4.8], fov: 62 },
    { id: 'bed2', name: 'Bedroom 2', mode: 'walk', pos: [1.7, E + 1.6, -1.9], target: [-0.2, E + 1.1, -4.4], fov: 62 },
  ],
}
=== END FILE ===