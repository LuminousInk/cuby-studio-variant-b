import type { HomeSpec } from '../spec'

// Woodland Modern — the hero home, recreated from Cuby's golden-hour reference render:
// cedar centre volume with a wide slider and cube sconces, charcoal standing-seam volumes either side,
// a tall asymmetric gable on the right, a covered porch with stairs on the left, solar on the roofs,
// a raised stone patio retained by a mossy rock garden, lawn and young pines.
//
// Plan (metres): +x right, +z toward the lawn/camera. Floor at 0.9 m above the lawn.

const E = 0.9 // finished floor elevation

export const woodland: HomeSpec = {
  id: 'woodland-modern',
  name: 'Canyon Modern',
  collection: 'Pacific Palisades',
  tagline: 'Canyon living above the Pacific',
  description: 'Cedar and charcoal standing-seam volumes around a vaulted great room that opens onto a stone terrace and rock garden.',
  facts: { beds: 3, baths: 2, sqft: 2110, width: "82'", depth: "28'", stories: 1, extra: ['Covered porch 230 SF', 'Stone terrace 230 SF', 'Vaulted great room', '6.3 kW solar'] },
  finishOptions: ['siding', 'metal', 'roof', 'trim', 'frames', 'door', 'interior'],
  finishes: { siding: 'natural-cedar', metal: 'charcoal', stucco: 'chalk', roof: 'charcoal', trim: 'black', frames: 'black', door: 'black', interior: 'light-oak' },
  plinth: 0.6,
  site: {
    climate: 'palisades',
    sky: 'golden',
    sunAzimuth: -62,
    sunElevation: 14,
    ground: 'lawn',
    slope: { toward: -145, grade: 0.3 },
    ocean: true,
    mounds: [
      { x: 0.5, z: -1, rx: 19, rz: 9.5, h: 0.42 }, // house pad
      { x: -1.6, z: 6.9, rx: 5.6, rz: 3.0, h: 0.62 }, // rock garden berm in front of the terrace
      { x: -10, z: 6.4, rx: 4.2, rz: 2.0, h: 0.28 },
    ],
    beds: [
      { id: 'rock-garden', poly: [[-6.4, 6.6], [2.6, 6.6], [3.4, 8.4], [1.6, 10.2], [-2.2, 10.9], [-5.6, 10.2], [-7.2, 8.4]], ground: 'mulch', density: 0.85, plants: ['agave', 'aloe', 'grassPlume', 'lavender', 'succulent', 'rosemary', 'grass', 'birdOfParadise'], rocks: 11 },
      { id: 'porch-bed', poly: [[-13.6, 5.7], [-5.3, 5.7], [-5.3, 6.6], [-7.2, 7.2], [-12.4, 7.0], [-13.6, 6.6]], ground: 'mulch', density: 0.6, plants: ['birdOfParadise', 'aloe', 'grassPlume', 'lavender', 'agave'], rocks: 4 },
      { id: 'east-bed', poly: [[2.7, 3.5], [8.4, 3.5], [8.4, 4.4], [2.7, 4.4]], ground: 'pebbles', density: 0.45, plants: ['rosemary', 'lavender', 'grassPlume', 'succulent'], rocks: 2 },
      { id: 'wing-bed', poly: [[8.5, 2.7], [15.1, 2.7], [15.1, 3.6], [8.5, 3.6]], ground: 'mulch', density: 0.5, plants: ['agave', 'succulent', 'grassPlume', 'rosemary'], rocks: 2 },
    ],
    paths: [
      { id: 'stepping', pts: [[-14.9, 4.4], [-15.6, 6.8], [-14.6, 9.4], [-12.2, 11.6], [-9, 13.2]], width: 0.75, kind: 'stepping' },
    ],
    trees: [
      { species: 'olive', x: -12.5, z: 19.5, scale: 1.05, rot: 40 },
      { species: 'oak', x: -26, z: 13, scale: 1.1, rot: 120 },
      { species: 'olive', x: 26, z: 2, scale: 0.9 },
      { species: 'palm', x: -17.5, z: 9.5, scale: 1.0, rot: 200 },
      { species: 'palm', x: -19.6, z: 11.4, scale: 0.8, rot: 20 },
      { species: 'eucalyptus', x: -19, z: -6, scale: 0.95 },
      { species: 'stonePine', x: -9, z: -13, scale: 0.92, rot: 90 },
      { species: 'oak', x: 3, z: -14, scale: 0.95, rot: 33 },
      { species: 'eucalyptus', x: 14, z: -12, scale: 1.0, rot: 200 },
      { species: 'stonePine', x: 22, z: -4, scale: 0.9, rot: 270 },
      { species: 'kingPalm', x: 19.5, z: 6.5, scale: 1.0, rot: 10 },
      { species: 'jacaranda', x: -24, z: 2, scale: 1.0 },
    ],
    forest: { inner: 26, outer: 120, count: 60, species: ['oak', 'olive', 'stonePine', 'eucalyptus', 'palm', 'chaparral', 'chaparral', 'chaparral', 'chaparral', 'chaparral'] },
    rocks: [{ x: -15.6, z: 3.0, r: 1.0, n: 3 }, { x: 16.8, z: 3.6, r: 1.2, n: 3 }],
  },
  levels: [
    {
      id: 'main', name: 'Main level', elevation: E, ceiling: 2.75,
      corners: {
        // left volume (primary suite)
        l_fl: [-10, 3.0], l_fr: [-5.2, 3.0], l_bl: [-10, -5.0], l_br: [-5.2, -5.0],
        l_mid_w: [-10, -1.0], l_mid_e: [-5.2, -1.0], l_div: [-7.4, -1.0], l_div_b: [-7.4, -5.0],
        // centre volume (great room)
        c_fl: [-5.2, 3.4], c_fm: [0.0, 3.4], c_fr: [2.6, 3.4], c_br: [2.6, -5.0],
        // right volume (dining + pantry + mud hall)
        r_fr: [8.4, 3.4], r_br: [8.4, -5.0], r_e1: [8.4, 2.6], r_e2: [8.4, -4.0],
        r_mid_w: [2.6, -1.6], r_mid_e: [8.4, -1.6], r_div: [5.0, -1.6], r_div_b: [5.0, -5.0],
        // wing (bedrooms)
        e_fr: [15.0, 2.6], e_br: [15.0, -4.0],
        e_mid_w: [8.4, -1.2], e_mid_e: [15.0, -1.2], e_div_f: [11.4, 2.6], e_div_m: [11.4, -1.2],
        e_bath: [12.4, -1.2], e_bath_b: [12.4, -4.0],
      },
      walls: [
        // ---- exterior ----
        { id: 'w-l-front', a: 'l_fl', b: 'l_fr', outside: 'right', cladding: 'metal', openings: [
          { id: 'l-slider', kind: 'slider', at: 2.55, width: 2.4, sill: 0, head: 2.4, panes: 2 },
        ] },
        { id: 'w-c-stub', a: 'l_fr', b: 'c_fl', outside: 'right', cladding: 'siding' },
        { id: 'w-c-front-cedar', a: 'c_fl', b: 'c_fm', outside: 'right', cladding: 'siding', openings: [
          { id: 'c-slider', kind: 'slider', at: 2.6, width: 2.9, sill: 0, head: 2.5, panes: 2 },
        ] },
        { id: 'w-c-front-metal', a: 'c_fm', b: 'c_fr', outside: 'right', cladding: 'metal' },
        { id: 'w-r-front', a: 'c_fr', b: 'r_fr', outside: 'right', cladding: 'metal', openings: [
          { id: 'r-tall', kind: 'window', at: 1.35, width: 0.95, sill: 0.35, head: 2.75, transom: 1.6 },
          { id: 'r-wide', kind: 'window', at: 4.0, width: 1.9, sill: 0.85, head: 2.35, panes: 2 },
        ] },
        { id: 'w-r-east-a', a: 'r_fr', b: 'r_e1', outside: 'right', cladding: 'metal' },
        { id: 'w-r-east-b', a: 'r_e1', b: 'e_mid_w', outside: 'right', cladding: 'metal', claddingFrom: 4.45, thickness: 0.2 },
        { id: 'w-r-east-c', a: 'e_mid_w', b: 'r_e2', outside: 'right', cladding: 'metal', claddingFrom: 4.45, thickness: 0.2, openings: [
          { id: 're-door', kind: 'door', at: 1.4, width: 0.9, sill: 0, head: 2.1 },
        ] },
        { id: 'w-r-east-d', a: 'r_e2', b: 'r_br', outside: 'right', cladding: 'metal' },
        { id: 'w-e-front', a: 'r_e1', b: 'e_fr', outside: 'right', cladding: 'metal', openings: [
          { id: 'e-win1', kind: 'window', at: 1.5, width: 1.7, sill: 0.8, head: 2.3, panes: 2 },
          { id: 'e-win2', kind: 'window', at: 5.0, width: 1.7, sill: 0.8, head: 2.3, panes: 2 },
        ] },
        { id: 'w-e-east', a: 'e_fr', b: 'e_br', outside: 'right', cladding: 'metal', openings: [
          { id: 'e-win3', kind: 'window', at: 1.9, width: 1.2, sill: 0.9, head: 2.3 },
        ] },
        { id: 'w-e-back', a: 'e_br', b: 'e_bath_b', outside: 'right', cladding: 'metal', openings: [
          { id: 'e-win4', kind: 'window', at: 1.3, width: 0.9, sill: 1.5, head: 2.2 },
        ] },
        { id: 'w-e-back2', a: 'e_bath_b', b: 'r_e2', outside: 'right', cladding: 'metal', openings: [
          { id: 'e-win5', kind: 'window', at: 2.0, width: 0.8, sill: 1.4, head: 2.2 },
        ] },
        { id: 'w-r-back', a: 'r_br', b: 'r_div_b', outside: 'right', cladding: 'metal', openings: [
          { id: 'r-back-door', kind: 'door', at: 1.6, width: 0.95, sill: 0, head: 2.2, canopy: true },
        ] },
        { id: 'w-r-back2', a: 'r_div_b', b: 'c_br', outside: 'right', cladding: 'metal' },
        { id: 'w-c-back', a: 'c_br', b: 'l_br', outside: 'right', cladding: 'siding', openings: [
          { id: 'c-kitchen-win', kind: 'window', at: 3.9, width: 2.4, sill: 1.12, head: 2.25, panes: 2 },
        ] },
        { id: 'w-l-back', a: 'l_br', b: 'l_div_b', outside: 'right', cladding: 'metal', openings: [
          { id: 'l-closet-win', kind: 'window', at: 1.1, width: 0.6, sill: 1.6, head: 2.25 },
        ] },
        { id: 'w-l-back2', a: 'l_div_b', b: 'l_bl', outside: 'right', cladding: 'metal', openings: [
          { id: 'l-bath-win', kind: 'window', at: 1.3, width: 1.4, sill: 1.5, head: 2.3 },
        ] },
        { id: 'w-l-west-a', a: 'l_bl', b: 'l_mid_w', outside: 'right', cladding: 'metal' },
        { id: 'w-l-west-b', a: 'l_mid_w', b: 'l_fl', outside: 'right', cladding: 'metal', openings: [
          { id: 'l-west-win', kind: 'window', at: 2.0, width: 1.6, sill: 0.75, head: 2.35, panes: 2 },
        ] },
        // ---- interior ----
        { id: 'i-l-c', a: 'l_br', b: 'l_mid_e', thickness: 0.14 },
        { id: 'i-l-c2', a: 'l_mid_e', b: 'l_fr', thickness: 0.14, openings: [
          { id: 'd-primary', kind: 'door', at: 0.55, width: 0.9, sill: 0, head: 2.1 },
        ] },
        { id: 'i-l-mid', a: 'l_mid_w', b: 'l_div', openings: [{ id: 'd-pbath', kind: 'door', at: 0.52, width: 0.82, sill: 0, head: 2.1 }] },
        { id: 'i-l-mid2', a: 'l_div', b: 'l_mid_e' },
        { id: 'i-l-div', a: 'l_div', b: 'l_div_b', openings: [{ id: 'd-closet', kind: 'opening', at: 2.44, width: 0.9, sill: 0, head: 2.1 }] },
        { id: 'i-c-r', a: 'c_br', b: 'r_mid_w', thickness: 0.16, outside: 'left', cladding: 'metal', claddingFrom: 5.05, openings: [
          { id: 'd-pantry', kind: 'door', at: 1.7, width: 0.85, sill: 0, head: 2.1 },
        ] },
        { id: 'i-c-r2', a: 'r_mid_w', b: 'c_fr', thickness: 0.16, outside: 'left', cladding: 'metal', claddingFrom: 5.05, openings: [
          { id: 'o-dining', kind: 'opening', at: 2.6, width: 3.2, sill: 0, head: 2.45 },
        ] },
        { id: 'i-r-mid', a: 'r_mid_w', b: 'r_div' },
        { id: 'i-r-mid2', a: 'r_div', b: 'r_mid_e', openings: [{ id: 'o-mud', kind: 'opening', at: 1.6, width: 1.2, sill: 0, head: 2.2 }] },
        { id: 'i-r-div', a: 'r_div', b: 'r_div_b' },
        { id: 'i-e-mid', a: 'e_mid_w', b: 'e_div_m', openings: [{ id: 'd-bed2', kind: 'door', at: 1.1, width: 0.85, sill: 0, head: 2.1 }] },
        { id: 'i-e-mid2', a: 'e_div_m', b: 'e_bath', openings: [{ id: 'd-bed3', kind: 'door', at: 0.5, width: 0.8, sill: 0, head: 2.1 }] },
        { id: 'i-e-mid3', a: 'e_bath', b: 'e_mid_e' },
        { id: 'i-e-div', a: 'e_div_f', b: 'e_div_m' },
        { id: 'i-e-bath', a: 'e_bath', b: 'e_bath_b', openings: [{ id: 'd-bath2', kind: 'door', at: 1.61, width: 0.8, sill: 0, head: 2.1 }] },
      ],
      rooms: [
        { id: 'great', name: 'Great Room', kind: 'living', poly: ['c_fl', 'c_fm', 'c_fr', 'r_mid_w', 'c_br', 'l_br', 'l_mid_e', 'l_fr'], ceiling: 'vault' },
        { id: 'primary', name: 'Primary Suite', kind: 'bed', poly: ['l_fl', 'l_fr', 'l_mid_e', 'l_div', 'l_mid_w'], accent: '#8a9479' },
        { id: 'pbath', name: 'Primary Bath', kind: 'bath', poly: ['l_mid_w', 'l_div', 'l_div_b', 'l_bl'], floor: 'tile' },
        { id: 'closet', name: 'Walk-in Closet', kind: 'closet', poly: ['l_div', 'l_mid_e', 'l_br', 'l_div_b'] },
        { id: 'dining', name: 'Dining', kind: 'dining', poly: ['c_fr', 'r_fr', 'r_e1', 'e_mid_w', 'r_mid_e', 'r_div', 'r_mid_w'], ceiling: 'vault' },
        { id: 'pantry', name: 'Pantry + Laundry', kind: 'laundry', poly: ['r_mid_w', 'r_div', 'r_div_b', 'c_br'], floor: 'tile' },
        { id: 'mud', name: 'Mud Hall', kind: 'entry', poly: ['r_div', 'r_mid_e', 'e_mid_w', 'r_e2', 'r_br', 'r_div_b'], floor: 'tile' },
        { id: 'bed2', name: 'Bedroom 2', kind: 'bed', poly: ['r_e1', 'e_div_f', 'e_div_m', 'e_mid_w'] },
        { id: 'bed3', name: 'Bedroom 3', kind: 'bed', poly: ['e_div_f', 'e_fr', 'e_mid_e', 'e_bath', 'e_div_m'] },
        { id: 'hall', name: 'Hall', kind: 'hall', poly: ['e_mid_w', 'e_div_m', 'e_bath', 'e_bath_b', 'r_e2'] },
        { id: 'bath2', name: 'Bath', kind: 'bath', poly: ['e_bath', 'e_mid_e', 'e_br', 'e_bath_b'], floor: 'tile' },
      ],
    },
  ],
  roofDetails: {
    'roof-e': { services: [{ kind: 'vent', at: [0.4, -1.2] }, { kind: 'condenser', at: [1.9, -2.1] }] },
  },
  roofs: [
    { id: 'roof-l', kind: 'shed', x: -7.6, z: -1.0, w: 4.8, d: 8.0, eave: E + 3.0, ridge: E + 3.55, dir: 'w', overhang: { n: 0.35, s: 0.45, e: 0, w: 0.45 } },
    { id: 'roof-c', kind: 'shed', x: -1.3, z: -0.8, w: 7.8, d: 8.4, eave: E + 3.55, ridge: E + 5.15, dir: 'w', overhang: { n: 0.4, s: 0.65, e: 0.3, w: 0 },
      solar: { rows: 2, cols: 6, fromTop: 0.5 } },
    { id: 'roof-r', kind: 'gable', x: 5.5, z: -0.8, w: 5.8, d: 8.4, eave: E + 3.85, ridge: E + 5.5, dir: 'ns', ridgeAt: 0.66, overhang: { n: 0.4, s: 0.6, e: 0.4, w: 0 },
      solar: { rows: 1, cols: 5, fromTop: 0.3 } },
    { id: 'roof-e', kind: 'shed', x: 11.7, z: -0.7, w: 6.6, d: 6.6, eave: E + 2.95, ridge: E + 3.3, dir: 'e', overhang: { n: 0.4, s: 0.5, e: 0.45, w: 0 } },
    { id: 'roof-porch', kind: 'shed', x: -9.4, z: 4.3, w: 8.4, d: 2.6, eave: E + 2.6, ridge: E + 2.78, dir: 's', overhang: { n: 0, s: 0.3, e: 0, w: 0.35 },
      thickness: 0.22, soffit: 'wood', posts: [[-13.45, 5.45], [-9.6, 5.45], [-5.75, 5.45]], postSize: 0.11,
      solar: { rows: 1, cols: 6, fromTop: 0.25 } },
  ],
  platforms: [
    { id: 'porch', poly: [[-13.6, 3.0], [-13.6, 5.6], [-5.2, 5.6], [-5.2, 3.0]], top: E - 0.02, material: 'deck', skirt: 'deck',
      stairs: [{ from: [-13.6, 4.35], to: [-15.05, 4.35], width: 1.25, railing: true }],
      railings: [0, 1], railingStyle: 'horizontal' },
    { id: 'terrace', poly: [[-5.2, 3.4], [-5.2, 6.7], [2.6, 6.7], [2.6, 3.4]], top: E - 0.03, material: 'stone', skirt: 'stone' },
  ],
  furniture: [
    { id: 'osofa', type: 'outdoorSofa', x: -0.1, z: 5.4, rot: 180, p: { len: 2.2 } },
    { id: 'ochair', type: 'outdoorChair', x: -2.3, z: 5.4, rot: 180 },
    { id: 'otable', type: 'outdoorCoffeeTable', x: -1.2, z: 6.15, rot: 0 },
    { id: 'urn1', type: 'planterUrn', x: 2.1, z: 6.1, p: { h: 0.82, seed: 3 } },
    { id: 'urn2', type: 'planterUrn', x: -4.6, z: 5.9, p: { h: 0.6, seed: 7 } },
    { id: 'bowl1', type: 'lowPlanter', x: 0.5, z: 6.3 },
    { id: 'ac', type: 'model:aircon', x: 2.15, z: 3.95, rot: 0 },
    { id: 'pchair1', type: 'outdoorChair', x: -10.8, z: 4.4, rot: 20 },
    { id: 'pchair2', type: 'outdoorChair', x: -8.9, z: 4.4, rot: -20 },
    { id: 'rug-living', type: 'rug', x: -2.183, z: 1.35, p: { len: 3, wid: 2.5 }, rot: -90 },
    { id: 'sofa', type: 'sofa', x: -0.743, z: 1.35, rot: -90, p: { len: 2.6 } },
    { id: 'ctable', type: 'coffeeTable', x: -2.083, z: 1.35, rot: -90, p: { shape: 'oval' } },
    { id: 'living-art', type: 'art', x: 1.12, z: 3.28, y: E + 1.09, rot: 180, p: { w: 1.14, h: 0.82, frame: 'oak' } },
    { id: 'chair2', type: 'armchair', x: -1.643, z: -0.292, rot: -15 },
    { id: 'flamp', type: 'floorLamp', x: -1.78, z: -1.30, rot: -90 },
    { id: 'fire', type: 'fireplace', x: -4.86, z: 1.35, rot: 90, p: { len: 2.4, h: 2.9 } },
    { id: 'krun', type: 'kitchenRun', x: -4.72, z: -3, rot: 90, p: { len: 3.6, sinkAt: 0.5, rangeAt: -1.1, uppers: 'none' } },
    { id: 'island', type: 'island', x: -2.85, z: -3, rot: 90, p: { len: 3, seats: 3 } },
    { id: 'stool1', type: 'barStool', x: -2.1, z: -3.8, rot: -90 },
    { id: 'stool2', type: 'barStool', x: -2.1, z: -3, rot: -90 },
    { id: 'stool3', type: 'barStool', x: -2.1, z: -2.2, rot: -90 },
    { id: 'pend1', type: 'pendant', x: -2.85, z: -2.4, y: 'ceiling', p: { style: 'dome', drop: 1.35 } },
    { id: 'pend2', type: 'pendant', x: -2.85, z: -3.6, y: 'ceiling', p: { style: 'dome', drop: 1.35 } },
    { id: 'dining', type: 'diningSet', x: 5.597, z: 1.01, rot: 0, p: { len: 2.2, wid: 1, chairs: 6 } },
    { id: 'dining-art', type: 'art', x: 8.29, z: 1.0, y: E + 1.06, rot: -90, p: { w: 1.35, h: 0.87, frame: 'black' } },
    { id: 'pend3', type: 'pendant', x: 5.597, z: 1.01, y: 'ceiling', p: { style: 'globe', drop: 1.6, dia: 0.5 } },
    { id: 'shelves', type: 'shelving', x: 3.4, z: -1.3, rot: 0, p: { len: 1.4 } },
    { id: 'pbed', type: 'bed', x: -7.595, z: 0.687, rot: 0, p: { size: 'king' } },
    { id: 'pns2', type: 'nightstand', x: -8.83, z: -0.735, rot: 0, p: { w: 0.34 } },
    { id: 'plamp2', type: 'tableLamp', x: -8.83, z: -0.735, y: 1.42 },
    { id: 'prug', type: 'rug', x: -7.595, z: 1.115, rot: 0, p: { len: 3, wid: 2.3 } },
    { id: 'part', type: 'art', x: -7.595, z: -0.935, y: 2.26, rot: 0, p: { w: 1.5, h: 0.7, seed: 4, frame: 'oak' } },
    { id: 'pcurtain', type: 'curtain', x: -7.45, z: 2.96, p: { w: 3, h: 2.55, open: 0.35 } },
    { id: 'pns3', type: 'nightstand', x: -6.36, z: -0.735, rot: 0, p: { w: 0.34 } },
    { id: 'plamp3', type: 'tableLamp', x: -6.36, z: -0.735, y: 1.42 },
    { id: 'pvan', type: 'vanity', x: -9.57, z: -3, rot: 90, p: { len: 1.4, sinks: 2, mirror: false } },
    { id: 'ptub', type: 'tub', x: -8.7, z: -4.43, rot: 0 },
    { id: 'pshower', type: 'shower', x: -7.91, z: -2.33, rot: -90, p: { w: 1, d: 0.9 } },
    { id: 'ptoilet', type: 'toilet', x: -8.7, z: -1.43, rot: 180 },
    { id: 'pward', type: 'wardrobe', x: -5.67, z: -3, rot: -90, p: { len: 2.4 } },
    { id: 'b2bed', type: 'bed', x: 10.187, z: 0.925, rot: 90, p: { size: 'queen' } },
    { id: 'b2ns', type: 'nightstand', x: 8.765, z: 2.1, rot: 90, p: { w: 0.45 } },
    { id: 'b2ns2', type: 'nightstand', x: 8.765, z: -0.25, rot: 90, p: { w: 0.45 } },
    { id: 'b2lamp1', type: 'tableLamp', x: 8.765, z: 2.1, y: 1.42 },
    { id: 'b2lamp2', type: 'tableLamp', x: 8.765, z: -0.25, y: 1.42 },
    { id: 'b3bed', type: 'bed', x: 13.09, z: 1.085, rot: 90, p: { size: 'queen' } },
    { id: 'b3ns', type: 'nightstand', x: 11.67, z: 2.2, rot: 90, p: { w: 0.45 } },
    { id: 'b3ns2', type: 'nightstand', x: 11.67, z: -0.04, rot: 90, p: { w: 0.45 } },
    { id: 'b3lamp1', type: 'tableLamp', x: 11.67, z: 2.2, y: 1.42 },
    { id: 'b3lamp2', type: 'tableLamp', x: 11.67, z: -0.04, y: 1.42 },
    { id: 'b3dresser', type: 'dresser', x: 13.9, z: -0.9, rot: 0 },
    { id: 'bvan', type: 'vanity', x: 13.8, z: -3.55, rot: 0, p: { len: 1.2, sinks: 1, mirror: false } },
    { id: 'bshower', type: 'shower', x: 13.7, z: -1.75, rot: 180, p: { w: 1, d: 0.9 } },
    { id: 'btoilet', type: 'toilet', x: 14.6, z: -1.65, rot: 180 },
  ],
  views: [
    { id: 'hero', name: 'Terrace', mode: 'orbit', pos: [-6.2, 1.55, 15.8], target: [0.6, 2.7, 2.6], fov: 54 },
    { id: 'front', name: 'Front', mode: 'orbit', pos: [0.5, 4.5, 30], target: [0.5, 2.5, 0], fov: 45 },
    { id: 'porch', name: 'Porch', mode: 'orbit', pos: [-19, 2.2, 14], target: [-9.5, 2.0, 3.5], fov: 50 },
    { id: 'aerial', name: 'Aerial', mode: 'orbit', pos: [18, 19, 26], target: [0, 1.5, -0.5], fov: 45 },
    { id: 'great', name: 'Great Room', mode: 'walk', pos: [1.6, E + 1.6, -0.9], target: [-3.6, E + 1.3, 2.4], fov: 62 },
    { id: 'kitchen', name: 'Kitchen', mode: 'walk', pos: [-3.6, E + 1.6, 2.6], target: [-3.25, E + 1.15, -3.4], fov: 62 },
    { id: 'dining', name: 'Dining', mode: 'walk', pos: [-0.25, E + 1.6, 1.5], target: [6.5, E + 1.2, 0.8], fov: 62 },
    { id: 'primary', name: 'Primary Suite', mode: 'walk', pos: [-6.08, E + 1.6, 2.36], target: [-7.6, E + 1.0, -0.9], fov: 64 },
    { id: 'bedroom', name: 'Bedroom 2', mode: 'walk', pos: [10.68, E + 1.6, -0.63], target: [8.8, E + 1.0, 1.6], fov: 62 },
  ],
}
