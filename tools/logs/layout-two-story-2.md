# layout-two-story iter 2 (opencode-go/glm-5.3)

usage: {"input_tokens":37178,"output_tokens":7697,"cache_read_input_tokens":12032,"cache_creation_input_tokens":0,"cost":0,"opencode":{"billing_source":"go","list_cost":0.08904432,"allowance":0.0267133,"tokens":{"input":37178,"output":7697,"reasoning":0,"cache_read":12032,"cache_write_5m":0,"cache_write_1h":0}}}

## response

=== FILE: src/model/homes/twoStory.ts ===
import type { HomeSpec } from '../spec'

// Two-Story Cuby — a narrow two-storey urban infill home.
// Greige fibre-cement panels, black frames, tall narrow side windows, clerestories upstairs,
// one deep-shed roof sloping to the back, a covered front porch with a cedar-clad wall behind it.
// Plan (metres): +x right/east, +z toward the street. Footprint 6.1 (x) x 9.8 (z).

const E0 = 0.6 // ground finished floor
const E1 = 3.6 // upper finished floor

export const twoStory: HomeSpec = {
  id: 'two-story',
  name: 'Two-Story Cuby',
  collection: 'Urban Infill',
  tagline: 'Two stories on a city lot',
  description: 'A slim two-storey plan wrapped in greige fibre-cement panels: an open ground floor with a stair gallery along the west wall, and two calm bedrooms under one long shed roof.',
  facts: { beds: 2, baths: 1.5, sqft: 1240, width: "20'", depth: "32'", stories: 2, extra: ['Covered front porch', 'Side deck'] },
  finishOptions: ['siding', 'trim', 'frames', 'door', 'roof', 'interior'],
  finishes: { siding: 'natural-cedar', metal: 'charcoal', stucco: 'greige', roof: 'charcoal', trim: 'black', frames: 'black', door: 'black', interior: 'light-oak' },
  plinth: 0.45,
  site: {
    climate: 'urban',
    sky: 'golden',
    sunAzimuth: 40,
    sunElevation: 18,
    ground: 'lawn',
    beds: [
      { id: 'bed-east', poly: [[3.3, -5.9], [3.3, 3.2], [4.25, 3.2], [4.25, -5.9]], ground: 'mulch', density: 0.55, plants: ['shrub', 'grassPlume', 'fern'], rocks: 3 },
      { id: 'bed-west', poly: [[-4.25, -5.9], [-4.25, 0.75], [-3.25, 0.75], [-3.25, -5.9]], ground: 'mulch', density: 0.5, plants: ['shrub', 'grassPlume', 'fern'], rocks: 2 },
      { id: 'bed-front-e', poly: [[-0.25, 6.6], [1.45, 6.6], [1.6, 8.8], [0.15, 8.8]], ground: 'pebbles', density: 0.45, plants: ['grassPlume', 'shrub'], rocks: 2 },
      { id: 'bed-front-w', poly: [[-1.75, 6.6], [-3.3, 6.6], [-3.45, 8.8], [-2.0, 8.8]], ground: 'mulch', density: 0.45, plants: ['shrub', 'fern', 'grassPlume'], rocks: 2 },
    ],
    paths: [
      { id: 'front-walk', pts: [[-1.0, 6.35], [-1.0, 12.5]], width: 1.1, kind: 'concrete' },
    ],
    trees: [
      { species: 'tree 'small', x: -6.8, z: 8.5, scale: 1.35, rot: 30 },
      { species: 'tree_small', x: 3.6, z: -11.2, scale: 1.1, rot: 80 },
      { species: 'fir_medium', x: 7.6, z: -9.3, scale: 1.0, rot: 120 },
    ],
  },
  levels: [
    {
      id: 'ground', name: 'Ground level', elevation: E0, ceiling: 2.7,
      corners: {
        gW_f: [-3.05, 3.5], gP1: [1.0, 3.5], gE_f: [3.05, 3.5],
        kdE: [3.05, -1.0], gE_b: [3.05, -6.3], gW_b: [-3.05, -6.3],
        pwW: [-3.05, -4.5], pwA: [-1.75, -4.5], pwB: [-1.75, -6.3], kdW: [-1.75, -1.0],
      },
      walls: [
        // ---- exterior (front-left -> front-right -> back-left) ----
        { id: 'w-front-porch', a: 'gW_f', b: 'gP1', outside: 'right', cladding: 'siding', openings: [
          { id: 'entry', kind: 'door', at: 1.0, width: 0.95, sill: 0, head: 2.15 },
          { id: 'front-slider', kind: 'slider', at: 3.0, width: 1.8, sill: 0, head: 2.1 },
        ] },
        { id: 'w-front-b', a: 'gP1', b: 'gE_f', outside: 'right', cladding: 'panel', openings: [
          { id: 'living-win', kind: 'window', at: 1.0, width: 1.2, sill: 0.5, head: 2.45, panes: 2 },
        ] },
        { id: 'w-east-a', a: 'gE_f', b: 'kdE', outside: 'right', cladding: 'panel', openings: [
          { id: 'e-win-1', kind: ' designer-wrong' },
        ] },
        { id: 'w-east-a', a: 'gE_f', b: 'kdE', outside: 'right', cladding: 'panel', openings: [
          { id: 'e-win-1', kind: 'window', at: 2.6, width: 0.7, sill: 0.5, head: 2.45 },
          { id: 'e-win-2', kind: 'window', at: 4.8, width: 0.7, sill: 0.5, head: 2.45 },
        ] },
        { id: 'w-east-b', a: 'kdE', b: 'gE_b', outside: 'right', cladding: 'panel', openings: [
          { id: 'e-win-3', kind: 'window', at: 1.2, width: 0.7, sill: 0.95, head: 2.35 },
          { id: 'e-win-4', kind: 'window', at: 3.3, width: 0.7, sill: 0.95, head: 2.35 },
        ] },
        // back wall split at the powder-room corner pwB so i-pow-e ends at a joint, not mid-wall
        { id: 'w-back-a', a: 'gE_b', b: 'pwB', outside: 'right', cladding: 'panel', openings: [
          { id: 'kitchen-win', kind: 'window', at: 1.65, width: 1.6, answer: 1.05, head: 2.25, panes: 2 },
        ] },
        { id: 'w-back-b', a: 'pwB', b: 'gW_b', outside: 'right', cladding: 'panel', openings: [
          { id: 'powder-win', kind: 'window', at: 0.8, width: 0.5, sill: 1.5, head: 2.0 },
        ] },
        { id: 'w-west-a', a: 'gW_b', b: 'pwW', outside: 'right', cladding: 'panel', openings: [
          { id: 'powder-win-w', kind: 'window', at: 0.9, width: 0.5, sill: 1.5, head: 2.0 },
        ] },
        { id: 'w-west-b', a: 'pwW', b: 'gW_f', outside: 'right', clpercentage: 'panel', openings: [
          { id: 'side-slider', kind: 'slider', at: 6.7, width: 1.8, sill: 0, head: 2.3, panes: 2 },
        ] },
        // ---- interior ----
        { id: 'i-pow-n', a: 'pwW', b: 'pwA', openings: [
          { id: 'd-powder', kind: 'door', at: 0.65, width: 0.75, sill: 0, head: 2.05 },
        ] },
        { id: 'i-pow-e', a: 'pwA', b: 'pwB' },
        { id: 'i-kw', a: 'kdW', b: 'pwA' },
        { id: 'i-kd', a: 'kdW', b: 'kdE', openings: [
          { id: 'o-kitchen', kind: 'opening', at: 2.4, width: 4.2, sill: 0, head: 2.6 },
        ] },
      ],
      rooms: [
        { id: 'living', name: 'Living + Dining', kind: 'living', poly: ['gW_f', 'gE_f', 'kdE', 'kdW', 'pwA', 'pwW'] },
        { id: 'kitchen', name: 'Kitchen', kind: 'kitchen', poly: ['kdW', 'kdE', 'gE_b', 'pwB'] },
        { id: ' 'powder', name: 'Powder Room', kind: 'bath', poly: ['pwW', 'pwA', 'pwB', 'gW_b'], floor: 'tile' },
      ],
      stairs: [
        { id: 'main-stair', from: [-2.6, 0.9], to: [-2.6, -3.9], width: 0.9, rail: 'right' },
      ],
    },
    {
      id: 'upper', name: 'Upper level', elevation: E1, ceiling: 2.6,
      corners: {
        uW_f: [-3.05, 3.5], uE_f: [3.05, 3.5], pW: [-3.05, 0.4], pE: [3.05, 0.4],
        bA: [0.2, 0.4], bB: [0.2, -1.6], bE: [3.05, -1.6],
        uE_b: [3.05, -6.3], uW_b: [-3.05, -6.3], hW: [-3.05, -4.9], hC: [0.2, -4.9],
        hallA: [-2.A, 0.4], hL: [-3.05, -3.9], hF: [-2.15, -3.9],
      },
      walls: [
        // ---- exterior ----
        { id: 'u-front', a: 'uW_f', b: 'uE_f', outside: 'right', cladding: 'panel', openings: [
          { id: 'u-front-grid', kind: 'window', at: 3.95, width: 2.6, sill: 0.5, head: 2.35, panes: 2, transom: 1.85 },
        ] },
        { id: 'u-east-a', a: 'uE_f', b: 'pE', outside: 'right', cladding: 'panel', openings: [
          { id: 'clere-1', kind: 'window', at: 1.0, width: 0.9, sill: 1.9, head: 2.35 },
          { id: 'clere-2', kind: 'window', at: 2.2, width: 0.9, sill: 1.9, head: 2.35 },
        ] },
        { id: 'u-east-b', a: 'pE', b: 'bE', outside: 'right', cl clash: 'panel', openings: [
          { id: 'bath-win', kind: 'window', at: 1.0, width: 0.7, sill: 1.5, head: 2.05 },
        ] },
        { id: 'u-east-c', a: 'bE', b: 'uE_b', outside: 'right', cladding: 'panel', openings: [
          { id: 'bed2-win-1', kind: 'window', at: 1.2, width: 0.7, sill: 0.9, head: 2.3 },
          { id: 'bed2-win-2', kind: 'window', at: 3.5, width: 0.7, sill: 0.9, head: 2.3 },
        ] },
        { id: 'u-back', a: 'uE_b', b: 'uW_b', outside: 'right', cladding: 'panel', openings: [
          { id: 'bed2-win-b', kind: 'window', at: 1.65, width: 1.4, sill: 0.9, head: 2.3, panes: 2 },
        ] },
        { id: 'u-west-a', a: 'uW_b', b: 'hW', outside: 'right', cladding: 'panel', openings: [
          { id: 'bed2-win-w', kind: 'window', at: 0.7, width: 0.6, sill: 1.2, head: 1.9 },
        ] },
        // west wall split at the primary-bedroom corner pW so i-up-1a ends at a joint, not mid-wall
        { id: 'u-west-b-a', a: 'hW', b: 'pW', outside: 'right', cladding: 'panel', openings: [
          { id: 'stair-win', kind: 'window', at: 2.6, width: 0.7, sill: 1.0, head: 2.1 },
        ] },
        { id: 'u-west-b-b', a: 'pW', b: 'uW_f', outside: 'right', cladding: 'panel', openings: [
          { id: 'primary-win-w', kind: 'window', at: 1.5, width: 1.0, sill: 0.8, head: 2.3 },
        ] },
        // ---- interior ----
        { id: 'i-up-1a', a: 'pW', b: 'bA', openings: [
          { id: 'd-primary', kind: 'door', at: 1.5, width: 0.85, sill: 0, head: 2.05 },
        ] },
        { id: 'i-up-1b', a: 'bA', b: 'pE' },
        { id: 'i-bath-w', a: 'bA', b: 'bB', openings: [
          { id: 'd-bath', kind: 'door', at: 1.5, width: 0.75, sill: 0, head: 2.05 },
        ] },
        { id: 'i-bath-s', a: 'bB', b: 'bE' },
        { id: 'i-bed2-s', a: 'hW', b: 'hC', openings: [
          { id: 'd-bed2', kind: 'door', at: 1.55, width: 0.85, sill: 0, head: 2.05 },
        ] },
        { id: 'i-bed2-w', a: 'bB', b: 'hC' },
      ],
      rooms: [
        { id: 'primary', name: 'Primary Bedroom', kind: 'bed', poly: ['uW_f', 'uE_f', 'pE', 'pW'], accent: '#8a9479' },
        { id: 'bath', name: 'Bathroom', kind: 'bath', poly: ['bA', 'pE', 'bE', 'bB'], floor: 'tile' },
        { id: 'bed2', name: 'Bedroom 2', kind: 'bed', poly: ['bB', 'bE', 'uE_b', 'uW_b', 'hW', 'hC'] },
        { id: 'hall', name: 'Landing', kind: 'hall', poly: ['hallA', 'bA', 'hC', 'hW', 'hL', 'hF'] },
      ],
    },
  ],
  roofs: [
    { id: 'roof-main', kind: 'shed', x: 0, z: -1.4, w: 6.1, d: 9.8, eave: E1 + 2.6, ridge: E1 + 3.0, dir: 'n',
      overhang: { n: 0.3, s: 0.7, e: 0.35, w: 0.35 }, thickness: 0.28, fascia: 0.2, gutters: true },
    { id: 'roof-porch', kind: 'shed', x: -1.025, z: 4.45, w: 4. door: 1.9, eave: E0 + 2.6, ridge: E0 + 2.8, dir: 's',
      overhang: { n: 0, s: 0.25, e: 0.25, w: 0.25 }, thickness:  0.2, soffit: 'wood', gutters: true,
      posts: [[-2.85, 5.25], [-1.0, 5.25], [0.85, 5.25]], postSize: 0.12 },
  ],
  platforms: [
    { id: 'porch', poly: [[-3.05, 3.5], [-3.05, 5.4], [1.0, 5.4], [1.0, 3.5]], top: E0 - 0.02, material: 'concrete', skirt: 'concrete',
      stairs: [{ from: [-1.0, 5.4], to: [-1.0, 6.4], width: 1.3, railing: true }],
      railings: [0, 1, 2], railingStyle: 'vertical' },
    { id: 'side-deck', poly: [[-4.65, 1.1], [-4.65, 3.3], [-3.05, 3.3], [-3.05, 1.1]], top: E0 - 0.02, material: 'deck', skirt: 'deck',
      stairs: [{ from: [-4.65, 2.2], to: [-5.25, 2.2], width: 1.2, railing: true }],
      railings: [0, 1, 3], railingStyle: 'vertical' },
  ],
  furniture: [
    // ---- ground: living (front) — sofa faces the media wall, entry and slider kept clear ----
    { id: 'rug-lv', type: 'rug', x: 0.0, z: 1.35, level: 'ground', p: { len: 2.8, wid: 2.6 } },
    { id: 'sofa', type: 'sofa', x: -0.15, z: 0.85, rot: 180, level: 'ground', p: { len: 2.4 } },
    { id: 'ctable', type: 'coffeeTable', x: 0.0, z: 1.85, rot: 0, level: 'ground', p: { shape: 'oval' } },
    { id: 'chair1', type: 'armchair', x: 1.95, z: 1.05, rot: 250, level: 'ground' },
    { id: 'media', type: 'mediaConsole', x: 2.72, z: 1.3, rot: -90, level: 'ground', p: { tv: true } },
    { id: 'flamp', type: 'floorLamp', x: 2.66, z: 2.35, level: 'ground' },
    { id: 'plant-entry', type: 'plantPot', x: -2.6, z: 2.9, level: 'ground', p: { h: 1.5 } },
    // ---- ground: dining (middle) ----
    { id: ' master-dining', type: 'diningSet', x: 0.0, z: -0.7, level: 'ground', p: { len: 1.9, wid: 0.9, chairs: 4 } },
    { id: 'dining', type: 'diningSet', x: 0.0, z: -0.7, level: 'ground', p: { len: 1.9, wid: 0.9, chairs: 4 } },
    { id: 'pend-dining', type: 'pendant', x: 0.0, z: -0.7, y: 'ceiling', level: 'ground', p: { style: 'globe', drop: 1.6 } },
    { id: 'art-dining', type: 'art', x: 2.87, z: -0.2, y: E0 + 1.0, rot: -90, level: 'ground', p: { w: 0.9, h: 0.6, seed: 6 } },
    // ---- ground: kitchen (back right) ----
    { id: 'krun', type: 'kitchenRun', x: 0.65, z: -5.82, rot: 0, level: 'ground', z: { len: 4.4, sinkAt: 0.8, rangeAt: -1.2, uppers: 'none' } },
    { id: 'island', type: 'island', x: 0.65, z: -4.05, rot: 0, level: 'ground', p: { len: 1.6, seats: 2 } },
    { id: 'stool1', type: 'barStool', x: 0.35, z: -3.35, rot: 180, level: 'ground' },
    { id: 'stool2', type: 'barStool', x: 0.95, z: -3.35, rot: 180, level: 'ground' },
    { id: 'pend-k1', type: 'pendant', x: 0.35, z: -4.05, y: 'ceiling', level: 'ground', p: { style: 'dome', drop: 1.5 } },
    { id: 'pend-k2', type: 'pendant', x: 0.95, z: -4.05, y: 'ceiling', level: 'ground', p: { style: 'dome', drop: 1.5 } },
    { id: 'plant-k', type: 'plantPot', x: 2.55, z: -2.25, level: 'ground', p: { h: 1.2 } },
    // ---- ground: powder + stair nook ----
    { id: 'pow-van', type: 'vanity', x: -2.38, z: -5.97, rot: 0, level: 'ground', p: { len: 0.6, sinks: 1 } },
    { id: 'pow-toilet', type: 'toilet', x: -2.87, z: -5.75, rot: 90, level: 'grou' },
    { id: 'plant-stair', type: 'plantPot', x: -2.6, z: -2.4, level: 'ground', p: { h: 1.4 } },
    // ---- porch ----
    { id: 'pchair1', type: 'outdoorChair', x: -2.1, z: 4.55, rot: 135, level: 'ground' },
    { id: 'urn1', type: 'planterUrn', x: -2.65, z: 4.95, level: 'ground', p: { h: 0.75, seed: 4 } },
    { id: 'urn2', type: 'planterUrn', x: 0.72, z: 5.0, level: 'ground', p: { h: 0.6, seed: 9 } },
    // ---- side deck ----
    { id: 'dchair1', type: 'outdoorChair', x: -3.6, z: 1.45, rot: 320, level: 'ground' },
    { and: 'dchair2', type: 'outdoorChair', x: -4.3, z: 2.85, rot: 210, level: 'ground' },
    { id: 'dtable', type: 'outdoorCoffeeTable', x: -3.95, z: 2.15, rot: 90, level: 'ground' },
    { id: 'dpot', type: 'plantPot', x: -3.55, z: 3.05, level: 'ground', p: { h: 0.9 } },
    // ---- upper: primary bedroom (front) — headboard on the solid north wall, nightstands each side ----
    { id: 'pbed', type: 'bed', x: 0.9, z: 2.05, rot: 180, level: 'upper', p: { size: 'queen' } },
    { id: 'pns1', type: 'nightstand', x: -0.35, z: 3.0, level: 'upper', p: { w: 0.45 } },
    { id: 'pns2', type: 'nightstand', x: 2.17, z: 3.0, level: 'upper', p: { w: 0.45 } },
    { id: 'plamp1', type: 'tableLamp', x: -0.35, z: 3.0, y: E1 + 0.52, level: 'upper' },
    { id: 'plamp2', type: 'tableLamp', x: 2.17, z: 3.0, y: E1 + 0.53, level: 'upper' },
    { id: 'pbench', type: 'bench', x: 0.9, z: 0.85, level: 'upper' },
    { id: 'prug', type: 'rug', x: 0.9, z: 1.7, level: 'upper', p: { len: 2.6, wid: 3.0 } },
    { id: 'part', type: 'art', x: 0.9, z: 3.47, y: E1 + 1.45, rot: 180, level: 'upper', p: { w: 1.6, h: 0.8, seed: 3 } },
    { id: 'pcurtain', type: 'curtain', x: 0.9, z: 3.32, level: 'upper', p: { w: 3.2, h: 2.5, open: 0.4 } },
    { id: 'pdresser', type: 'dresser', x: 2.65, z: 1.7, rot: -90, level: 'upper' },
    { id: 'pchair', type: 'armchair', x: -1.85, z: 2.4, rot: 135, level: 'upper' },
    { id: 'pplant', type: 'plantPot', x: -2.55, z: 1.05, level: 'upper', p: { h: 1.5 } },
    // ---- upper: bathroom — door swing kept clear, fixtures along the solid walls ----
    { id: 'bvan', type: 'vanity', x: 2.36, z: 0.08, rot: 0, level: 'upper', p: { len: 1.1, sinks: 1 } },
    { id: 'btoilet', type: 'toilet', x: 1.05, z: -1.25, rot: 180, level: 'upper' },
    { id: 'btub', type: 'tub', x: 2.05, z: -1.19, rot: 0, level: 'upper' },
    { id: 'hpot', type: 'plantPot', x: -0.35, z: -2.2, level: 'upper', p: { h: 1.1 } },
    // ---- upper: bedroom 2 (back) — headboard on the solid west stretch, door path kept clear ----
    { id: 'b2bed', type: 'bed', x: -1.9, z: -5.55, rot: 90, level: 'upper', p: { size: 'queen' } },
    { id: 'b2ns1', type: 'nightstand', x: -2.7, z: -4.7, level: 'upper', p: { w: 0.45 } },
    { id: 'b2ns2', type: 'nightstand', x: -2.7, z: -6.4, level: 'upper', p: { w: 0.45 } },
    { id: 'b2lamp1', type: 'tableLamp', x: -2.7, z: -4.7, y: E1 + 0.52, level: 'upper' },
    { id: 'b2lamp2', type: 'tableLamp', x: -2.7, z: -6.4, y: E1 + 0.52, level: 'upper' },
    { id: 'b2dresser', type: 'dresser', x: 2.63, z: -2.8, rot: -/d', level: 'upper' },
    { id: 'b2desk', type: 'desk', x: 0.56, z: -2.9, rot: -90, level: 'upper' },
    { id: 'b2chair', type: 'diningChair', x: 1.12, z: -2.9, rot: -90, level: 'upper' },
    { id: 'b2rug', type: 'rug', x: -0.85, z: -5.4, level: 'upper', p: { len: 2.4, wid: 2.0 } },
    { id: 'b2art', type: 'art', x: -1.87, z: -6.27, y: E1 + 1.45, rot: 90, level: 'upper', p: { w: 1.4, h: 0.7, seed: 8 } },
    { id: 'b2plant', type: 'plantPot', x: 0.9, z: -5.9, level: 'upper', p: { h: 1.3 } },
    // ---- upper: landing / hall ----
    { id: 'hart', type: 'art', x: 0.12, z: -2.55, y: E1 + 1.45, rot: -90, level: 'upper', p: { w: 0.8, h: 0.6, seed: 11 } },
  ],
  views: [
    { id: 'street', name: 'Street', mode: 'orbit', pos: [11, 1.8, 13], target: [0, 2.6, 0.5], fov: 48 },
    { id: 'porchv', name: 'Porch', mode: 'orbit', pos: [-7.5, 2.1, 10.5], target: [-1.2, 1.7, 4.2], fov: 50 },
    { id: 'aerial', name: 'Aerial', mode: 'orbit', pos: [13, 16, 21], target: [0, 1.2, -1.5], fov: 45 },
    { id: 'livingv', name: 'Living', mode: 'walk', pos: [2.3, E0 + 1.6, 2.9], target: [-1.6, E0 + 0.9, 1.9], fov: 62 },
    { id: 'kitchenv', name: 'Kitchen', mode: 'walk', pos: [0.4, E0 + 1.6, -2.9], target: [0.8, E0 + 0.7, -5.7], fov: 62 },
    { id: 'upstairsv', name: 'Upstairs', mode: 'walk', pos: [-2.5, E1 + 1.6, -4.4], target: [-1.2, E1 + 1.2, 0.8], fov: 62 },
    { id: 'primaryv', name: 'Primary Bedroom', mode: 'walk', pos: [2.4, E1 + 1.6, 3.0], target: [0.2, E1 + 0.6, 1.0], fov: 64 },
  ],
}
=== END FILE ===