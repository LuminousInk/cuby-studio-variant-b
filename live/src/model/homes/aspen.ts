import { standardVariants } from '../options'
import { listingView } from './listingView'
import type { FurnitureItem, HomeSpec, V2 } from '../spec'

// Aspen — a 111' hillside home stepping down a Pacific Palisades canyon lot, from the architect's A101–A105 set
// (Cuby "Aspen Renderings Custom"). Uphill (north) it is a single storey at grade: a 4-car garage, the entry block
// (foyer, laundry, powder, coat/mud closet), a west bedroom wing and an office/gym wing. Its heart is a 1,217 SF
// cedar-clad great room + kitchen that opens through a 5 m slider onto a 1,181 SF deck. Downhill (south) the ground
// drops 2.8 m so two lower suites walk out to a shared terrace beneath the deck. The independent ADU turns 20°
// off the west wing. In the model, +z points downhill toward the sea and +x toward the garage in plan.

const L = -2.79 // lower floor
const LT = -0.39 // lower roof and deck underside
const PATIO = L - 0.02
const ADU_YAW = -20
const aduAngle = -ADU_YAW * Math.PI / 180
const aduCos = Math.cos(aduAngle), aduSin = Math.sin(aduAngle)

/** Locate the ADU from the corner nearest the west wing, using a shared transform for the entire pavilion. */
function aduPoint([x, z]: V2): V2 {
  const dx = x + 16.15, dz = z + 7.85
  return [-12.47 + dx * aduCos - dz * aduSin, -6.11 + dx * aduSin + dz * aduCos]
}

function aduFurniture(items: FurnitureItem[]): FurnitureItem[] {
  return items.map((item) => {
    const [x, z] = aduPoint([item.x, item.z])
    return { ...item, x, z, rot: (item.rot ?? 0) + ADU_YAW }
  })
}

const [aduRoofX, aduRoofZ] = aduPoint([-19.15, -3.4])
const [aduLivingX, aduLivingZ] = aduPoint([-19.5, -5.5])
const [aduBedroomX, aduBedroomZ] = aduPoint([-19.5, -0.4])

export const aspen: HomeSpec = {
  id: 'aspen',
  name: 'Aspen',
  collection: 'Pacific Palisades',
  tagline: 'Hillside walk-out with guest suites',
  description: 'A cedar great room and a deck above the canyon, two walk-out guest suites below, a bedroom wing, office and gym, a 4-car garage and a separate ADU, wrapped in charcoal metal and cedar-tone panels.',
  facts: {
    beds: 6, baths: 5.5, sqft: 4375, width: "111'", depth: "74'8\"", stories: 2,
    extra: ['4-car garage 1,056 SF', 'Deck 1,181 SF', 'ADU 526 SF', 'Walk-out lower level 1,068 SF'],
  },
  finishOptions: ['siding', 'metal', 'roof', 'trim', 'frames', 'door', 'interior'],
  finishes: {
    siding: 'natural-cedar', metal: 'graphite', stucco: 'chalk', roof: 'charcoal',
    trim: 'black', frames: 'black', door: 'black', interior: 'light-oak',
  },
  site: {
    climate: 'palisades',
    sky: 'day',
    sunAzimuth: -66,
    sunElevation: 17,
    ground: 'lawn',
    slope: {
      toward: 0, grade: 0.3, flat: 8,
      grading: [
        // building pad round the house, garage court and ADU
        { poly: [[-27, -15], [27, -15], [27, 12.16], [-27, 12.16]], y: -0.12, batter: 0.2 },
        // walk-out terrace: the suites, the patio between them and the lower lawn. Edges 0-3 and 9 are the suites'
        // buried walls (retaining); the east and west lawns bank up to the pad at 45°.
        {
          poly: [[-15.25, 2.75], [-5.54, 2.75], [-5.54, 5.53], [7.75, 5.53], [7.75, 12.16], [28, 12.16], [28, 60], [-28, 60], [-28, 9.15], [-15.25, 9.15]],
          y: -2.95, batter: 1.0, mode: 'cut', walls: [0, 1, 2, 3, 9],
        },
        // The lower lawn continues across the walk-out terrace before banking into the bluff.
        { poly: [[-23, 22], [12, 22], [14, 33], [5, 38], [-11, 40], [-23, 41]], y: -3.25, batter: 0.32 },
      ],
    },
    ocean: true,
    mounds: [
      { x: -19, z: -24, rx: 11, rz: 6.5, h: 0.88, rot: 19 },
      { x: 20, z: -25, rx: 8.5, rz: 7.2, h: 1.02, rot: -19 },
    ],
    turf: [
      [[-28, -15], [-20, -17.4], [-10, -15.7], [-4, -20.2], [6, -22.7], [15, -18.2], [24, -13],
        [26, -4], [23, 3], [15, 8.6], [4, 9], [-15, 7], [-26, 7.3]],
      [[-25.5, 9.1], [-16, 9], [-7, 6.5], [8.1, 9.9], [18.4, 12.5], [18, 19.5],
        [15, 31], [4, 38.5], [-9, 41], [-20, 43], [-25.5, 35.5], [-26, 23]],
    ],
    beds: [
      { id: 'court', poly: [[-13.25, -3.2], [-12.45, -3.2], [-12.45, 1.9], [-14.7, 1.9]], ground: 'mulch', density: 0.55, plants: ['grassPlume', 'searsia', 'succulent', 'othonna'], rocks: 3 },
      { id: 'entry', poly: [[-2.8, -10.0], [-0.3, -10.0], [-0.3, -11.9], [-2.8, -11.9]], ground: 'pebbles', density: 0.55, plants: ['succulent', 'grassPlume', 'othonna'], rocks: 2 },
      { id: 'garage-side', poly: [[22.0, -9.6], [23.6, -9.6], [23.6, -1.8], [22.0, -1.8]], ground: 'mulch', density: 0.5, plants: ['searsia', 'grassPlume', 'rooibos'], rocks: 2 },
      { id: 'east-yard', poly: [[13.0, 2.0], [16.5, 2.0], [16.5, 7.6], [13.0, 7.6]], ground: 'pebbles', density: 0.45, plants: ['quiver', 'succulent', 'grassPlume'], rocks: 4 },
      { id: 'lower-west', poly: [[-25.5, 9.6], [-16.2, 9.6], [-16.2, 11.0], [-25.5, 11.0]], ground: 'mulch', density: 0.5, plants: ['grassPlume', 'rooibos', 'searsia'], rocks: 3 },
      { id: 'lower-east', poly: [[8.6, 12.6], [16.0, 12.6], [16.0, 14.0], [8.6, 14.0]], ground: 'mulch', density: 0.5, plants: ['grassPlume', 'searsia', 'othonna'], rocks: 3 },
    ],
    paths: [
      { id: 'apron', pts: [[13.83, -10.15], [13.83, -15.2]], width: 15.2, kind: 'concrete' },
      { id: 'drive', pts: [[13.0, -15.2], [13.0, -16.5], [11.5, -22], [8.5, -34]], width: 4.6, kind: 'drive' },
      { id: 'walk', pts: [[1.02, -10.45], [1.02, -12.6], [4.7, -14.35], [6.23, -14.35]], width: 1.4, kind: 'pavers' },
      { id: 'adu-walk', pts: [aduPoint([-18.2, -9.05]), [-13.2, -10.35], [-8.5, -11.75], [-4.0, -12.7], [0.3, -12.7]], width: 1.1, kind: 'stepping' },
      { id: 'lower-garden-walk', pts: [[-5.58, 17.06], [-7.0, 17.06], [-8.65, 11.99]], width: 1.42, kind: 'pavers' },
    ],
    trees: [
      { species: 'olive', x: -26.4, z: 4.7, scale: 1.1, rot: 40 },
      { species: 'oak', x: -25.0, z: -15.8, scale: 1.08, rot: 110 },
      { species: 'stonePine', x: -11.6, z: -18.7, scale: 0.86, rot: 120 },
      { species: 'stonePine', x: 24.5, z: -10.1, scale: 1.03, rot: 60 },
      { species: 'olive', x: 18.6, z: 11.7, scale: 0.91, rot: 200 },
      { species: 'oak', x: 27.3, z: 18.5, scale: 0.95, rot: 300 },
    ],
    forest: { inner: 37, outer: 100, count: 36, species: ['chaparral', 'chaparral', 'oak', 'olive', 'stonePine'] },
    rocks: [{ x: -21.0, z: 13.5, r: 1.2, n: 4 }, { x: 18.5, z: 14.5, r: 1.0, n: 3 }],
    noGrass: [
      [[-12.4, -6.4], [-5.8, -6.4], [-5.8, 6.3], [-12.4, 6.3]],
      [[-6.2, -9.4], [6.3, -9.4], [6.3, 3.2], [-6.2, 3.2]],
      [[5.8, -3.4], [12.5, -3.4], [12.5, 9.3], [5.8, 9.3]],
      [[5.8, -10.2], [21.9, -10.2], [21.9, -2.8], [5.8, -2.8]],
      [[-22.5, -8.2], [-15.8, -8.2], [-15.8, 1.4], [-22.5, 1.4]].map(([x, z]) => aduPoint([x, z])),
      [[-15.6, 2.4], [-5.7, 2.4], [-5.7, 9.5], [-15.6, 9.5]],
      [[5.8, 8.8], [8.1, 8.8], [8.1, 12.6], [5.8, 12.6]],
    ],
  },
  levels: [
    {
      id: 'main', name: 'Main level', elevation: 0, ceiling: 3.0,
      corners: {
        // west bedroom wing
        wNW: [-12.14, -6.12], wN3: [-8.09, -6.12], wN2: [-6.04, -6.12], kNE: [-3.03, -6.12],
        wW1: [-12.14, -2.07], wW2: [-12.14, 1.23], wW3: [-12.14, 2.8], wSW: [-12.14, 5.99],
        wS1: [-10.73, 5.99], wS2: [-7.49, 5.99], wSE: [-6.04, 5.99], gSW: [-6.04, 2.99],
        b3a: [-8.09, -3.47], hNW: [-7.49, -3.47], hNE: [-6.04, -3.47], hW1: [-7.49, -2.07], hW2: [-7.49, 1.23],
        cl1: [-10.73, 1.23], cl2: [-10.73, 2.8], hS0: [-7.49, 2.99],
        // entry block + great room
        cNW: [-3.03, -9.12], c1: [-0.78, -9.12], c2: [1.82, -9.12], c3: [3.42, -9.12], cNE: [6.08, -9.12],
        laSE: [-0.78, -6.12], fSE: [1.82, -6.12], p1: [1.82, -7.47], p2: [3.42, -7.47],
        gNE: [6.08, -6.12], gE1: [6.08, -3.12], gSE: [6.08, 2.99],
        // office / gym wing with the east stair hall
        oN1: [7.52, -3.12], oNE: [12.18, -3.12], oE1: [12.18, 2.94], oSE: [12.18, 8.99], oS1: [7.52, 8.99],
        hSW: [6.08, 8.99], oW1: [7.52, 2.94], hE0: [6.08, 6.07], hE1: [7.52, 6.07],
        // 4-car garage
        gaNW: [6.08, -9.89], gaNE: [21.58, -9.89], gaSE: [21.58, -3.12],
        // ADU
        ...Object.fromEntries(Object.entries({
          aNW: [-22.15, -7.85], aNE: [-16.15, -7.85], aSE: [-16.15, 1.05], aSW: [-22.15, 1.05],
          aW1: [-22.15, -4.1], aW2: [-22.15, -1.9], aE1: [-16.15, -2.7], aC1: [-18.99, -4.1], aC2: [-18.99, -2.7], aC3: [-18.99, -1.9],
        } satisfies Record<string, V2>).map(([id, point]) => [id, aduPoint(point)])),
      },
      walls: [
        // ---- exterior, south faces (west -> east) ----
        { id: 'w-mbath-s', a: 'wSW', b: 'wS1', outside: 'right', cladding: 'metal', top: 4.04 },
        { id: 'w-master-s', a: 'wS1', b: 'wS2', outside: 'right', cladding: 'metal', top: 4.04, openings: [
          { id: 'mst-win-1', kind: 'window', at: 0.73, width: 1.0, sill: 0.41, head: 3.85, transom: 2.35 },
          { id: 'mst-win-2', kind: 'window', at: 2.58, width: 1.0, sill: 0.41, head: 3.85, transom: 2.35 },
        ] },
        { id: 'w-stair-s', a: 'wS2', b: 'wSE', outside: 'right', cladding: 'metal', top: 4.04 },
        { id: 'w-wing-e', a: 'wSE', b: 'gSW', outside: 'right', cladding: 'metal', top: 4.04 },
        { id: 'w-great-s', a: 'gSW', b: 'gSE', outside: 'right', cladding: 'siding', top: 4.45, openings: [
          { id: 'gr-win-w', kind: 'window', at: 1.556, width: 2.0, sill: 0.3, head: 3.85, panes: 2, transom: 2.45 },
          { id: 'gr-slider', kind: 'slider', at: 6.058, width: 5.0, sill: 0, head: 2.75, panes: 4 },
          { id: 'gr-clere', kind: 'window', at: 6.058, width: 5.0, sill: 2.9, head: 3.85, panes: 4 },
          { id: 'gr-win-e', kind: 'window', at: 10.562, width: 2.0, sill: 0.3, head: 3.85, panes: 2, transom: 2.45 },
        ] },
        { id: 'w-hall-w', a: 'gSE', b: 'hSW', outside: 'right', cladding: 'metal', top: 4.04 },
        { id: 'w-hall-s', a: 'hSW', b: 'oS1', outside: 'right', cladding: 'metal', top: 4.04 },
        { id: 'w-gym-s', a: 'oS1', b: 'oSE', outside: 'right', cladding: 'metal', top: 4.04, openings: [
          { id: 'gym-win-s1', kind: 'window', at: 0.68, width: 1.0, sill: 0.41, head: 3.85, transom: 2.35 },
          { id: 'gym-win-s2', kind: 'window', at: 3.107, width: 2.0, sill: 0.41, head: 3.85, panes: 2, transom: 2.35 },
        ] },
        // ---- exterior, east faces (south -> north) ----
        { id: 'w-gym-e', a: 'oSE', b: 'oE1', outside: 'right', cladding: 'metal', top: 4.04, openings: [
          { id: 'gym-win-e', kind: 'window', at: 1.55, width: 2.0, sill: 0.41, head: 3.85, panes: 2, transom: 2.35 },
        ] },
        { id: 'w-office-e', a: 'oE1', b: 'oNE', outside: 'right', cladding: 'metal', top: 4.04, openings: [
          { id: 'office-win', kind: 'window', at: 4.507, width: 2.0, sill: 0.41, head: 3.85, panes: 2, transom: 2.35 },
        ] },
        { id: 'w-garage-s', a: 'oNE', b: 'gaSE', outside: 'right', cladding: 'siding', top: 3.56, openings: [
          { id: 'gar-win-1', kind: 'window', at: 1.774, width: 2.0, sill: 0.41, head: 3.2, panes: 2, transom: 1.95 },
          { id: 'gar-win-2', kind: 'window', at: 4.776, width: 2.0, sill: 0.41, head: 3.2, panes: 2, transom: 1.95 },
        ] },
        { id: 'w-garage-e', a: 'gaSE', b: 'gaNE', outside: 'right', cladding: 'siding', top: 3.56 },
        // ---- exterior, north faces (east -> west) ----
        { id: 'w-garage-n', a: 'gaNE', b: 'gaNW', outside: 'right', cladding: 'siding', top: 3.56, openings: [
          { id: 'gar-door-1', kind: 'garage', at: 4.626, width: 2.75, sill: 0, head: 2.3 },
          { id: 'gar-door-2', kind: 'garage', at: 7.626, width: 2.75, sill: 0, head: 2.3 },
          { id: 'gar-door-3', kind: 'garage', at: 10.629, width: 2.75, sill: 0, head: 2.3 },
          { id: 'gar-door-4', kind: 'garage', at: 13.629, width: 2.75, sill: 0, head: 2.3 },
        ] },
        { id: 'w-garage-stub', a: 'gaNW', b: 'cNE', outside: 'right', cladding: 'siding', top: 4.46 },
        { id: 'w-closet-n', a: 'cNE', b: 'c3', outside: 'right', cladding: 'metal', top: 4.46 },
        { id: 'w-powder-n', a: 'c3', b: 'c2', outside: 'right', cladding: 'metal', top: 4.46 },
        { id: 'w-foyer-n', a: 'c2', b: 'c1', outside: 'right', cladding: 'metal', top: 4.46, openings: [
          { id: 'entry', kind: 'door', at: 0.8, width: 1.0, sill: 0, head: 2.45, canopy: true, glazed: true },
        ] },
        { id: 'w-laundry-n', a: 'c1', b: 'cNW', outside: 'right', cladding: 'metal', top: 4.46 },
        { id: 'w-laundry-w', a: 'cNW', b: 'kNE', outside: 'right', cladding: 'metal', top: 4.46 },
        { id: 'w-kitchen-n', a: 'kNE', b: 'wN2', outside: 'right', cladding: 'metal', top: 4.45 },
        { id: 'w-bath2-n', a: 'wN2', b: 'wN3', outside: 'right', cladding: 'metal', top: 4.04 },
        { id: 'w-bed3-n', a: 'wN3', b: 'wNW', outside: 'right', cladding: 'metal', top: 4.04, openings: [
          { id: 'bed3-win', kind: 'window', at: 2.5, width: 2.0, sill: 0.45, head: 2.25, panes: 2 },
        ] },
        // ---- exterior, west faces (north -> south) ----
        { id: 'w-bed3-w', a: 'wNW', b: 'wW1', outside: 'right', cladding: 'metal', top: 4.04 },
        { id: 'w-bed2-w', a: 'wW1', b: 'wW2', outside: 'right', cladding: 'metal', top: 4.04, openings: [
          { id: 'bed2-win', kind: 'window', at: 1.003, width: 1.0, sill: 0.41, head: 3.85, transom: 2.35 },
        ] },
        { id: 'w-closet-w', a: 'wW2', b: 'wW3', outside: 'right', cladding: 'metal', top: 4.04 },
        { id: 'w-mbath-w', a: 'wW3', b: 'wSW', outside: 'right', cladding: 'metal', top: 4.04 },
        // ---- great room / house edges (cladding above the lower roofs next to them) ----
        { id: 'i-bath2-e', a: 'wN2', b: 'hNE', thickness: 0.2, outside: 'right', cladding: 'siding', claddingFrom: 4.34 },
        { id: 'i-hall-e', a: 'hNE', b: 'gSW', thickness: 0.2, outside: 'right', cladding: 'siding', claddingFrom: 4.34, openings: [
          { id: 'o-west-hall', kind: 'opening', at: 2.405, width: 1.8, sill: 0, head: 2.4 },
        ] },
        { id: 'i-closet-garage', a: 'cNE', b: 'gNE', thickness: 0.2, outside: 'left', cladding: 'siding', claddingFrom: 3.86, openings: [
          { id: 'd-garage', kind: 'door', at: 2.4, width: 0.85, sill: 0, head: 2.1 },
        ] },
        { id: 'i-great-garage', a: 'gNE', b: 'gE1', thickness: 0.2, outside: 'left', cladding: 'siding', claddingFrom: 3.86 },
        { id: 'i-great-hall', a: 'gE1', b: 'gSE', thickness: 0.2, outside: 'left', cladding: 'metal', claddingFrom: 4.34, openings: [
          { id: 'o-east-hall', kind: 'opening', at: 3.055, width: 5.6, sill: 0, head: 3.0 },
        ] },
        { id: 'i-hall-garage', a: 'gE1', b: 'oN1', thickness: 0.2, outside: 'left', cladding: 'siding', claddingFrom: 3.86, top: 4.04 },
        { id: 'i-office-garage', a: 'oN1', b: 'oNE', thickness: 0.2, outside: 'left', cladding: 'siding', claddingFrom: 3.86, top: 4.04, openings: [
          { id: 'gallery', kind: 'window', at: 2.305, width: 4.2, sill: 1.0, head: 2.6, panes: 3 },
        ] },
        // ---- interior partitions ----
        { id: 'i-bath2-s1', a: 'b3a', b: 'hNW', thickness: 0.15 },
        { id: 'i-bath2-s2', a: 'hNW', b: 'hNE', thickness: 0.15, openings: [
          { id: 'd-bath2', kind: 'door', at: 0.754, width: 0.8, sill: 0, head: 2.1, swing: 'in' },
        ] },
        { id: 'i-bath2-w', a: 'wN3', b: 'b3a', thickness: 0.15 },
        { id: 'i-hall-w1', a: 'hNW', b: 'hW1', thickness: 0.15, openings: [
          { id: 'd-bed3', kind: 'door', at: 0.753, width: 0.8, sill: 0, head: 2.1 },
        ] },
        { id: 'i-hall-w2', a: 'hW1', b: 'hW2', thickness: 0.15, openings: [
          { id: 'd-bed2', kind: 'door', at: 2.655, width: 0.85, sill: 0, head: 2.1 },
        ] },
        { id: 'i-hall-w3', a: 'hW2', b: 'wS2', thickness: 0.15, openings: [
          { id: 'd-master', kind: 'door', at: 0.655, width: 0.85, sill: 0, head: 2.1 },
        ] },
        { id: 'i-bed3-bed2', a: 'wW1', b: 'hW1', thickness: 0.15 },
        { id: 'i-bed2-closet', a: 'wW2', b: 'cl1', thickness: 0.15 },
        { id: 'i-bed2-master', a: 'cl1', b: 'hW2', thickness: 0.15 },
        { id: 'i-closet-e', a: 'cl1', b: 'cl2', thickness: 0.15, openings: [
          { id: 'd-closet', kind: 'door', at: 1.006, width: 0.6, sill: 0, head: 2.1 },
        ] },
        { id: 'i-mbath-e', a: 'cl2', b: 'wS1', thickness: 0.15, openings: [
          { id: 'd-mbath', kind: 'door', at: 0.55, width: 0.8, sill: 0, head: 2.1, swing: 'in' },
        ] },
        { id: 'i-closet-mbath', a: 'wW3', b: 'cl2', thickness: 0.15 },
        { id: 'i-laundry-s', a: 'kNE', b: 'laSE', thickness: 0.15 },
        { id: 'i-laundry-e', a: 'c1', b: 'laSE', thickness: 0.15, openings: [
          { id: 'd-laundry', kind: 'door', at: 2.3, width: 0.8, sill: 0, head: 2.1 },
        ] },
        { id: 'i-powder-w', a: 'c2', b: 'p1', thickness: 0.15 },
        { id: 'i-closet-w', a: 'p1', b: 'fSE', thickness: 0.15, openings: [
          { id: 'o-coat', kind: 'opening', at: 0.675, width: 1.0, sill: 0, head: 2.3 },
        ] },
        { id: 'i-powder-s', a: 'p1', b: 'p2', thickness: 0.15, openings: [
          { id: 'd-powder', kind: 'door', at: 1.05, width: 0.75, sill: 0, head: 2.1, swing: 'in' },
        ] },
        { id: 'i-powder-e', a: 'c3', b: 'p2', thickness: 0.15 },
        { id: 'i-closet-s', a: 'fSE', b: 'gNE', thickness: 0.15 },
        { id: 'i-office-w', a: 'oN1', b: 'oW1', thickness: 0.2, openings: [
          { id: 'd-office', kind: 'door', at: 3.105, width: 0.9, sill: 0, head: 2.2 },
        ] },
        { id: 'i-gym-w', a: 'oW1', b: 'oS1', thickness: 0.2, openings: [
          { id: 'd-gym', kind: 'door', at: 0.747, width: 0.9, sill: 0, head: 2.2 },
        ] },
        { id: 'i-office-gym', a: 'oW1', b: 'oE1', thickness: 0.2 },
        // ---- ADU ----
        { id: 'a-s', a: 'aSW', b: 'aSE', outside: 'right', cladding: 'siding', openings: [
          { id: 'adu-win-s', kind: 'window', at: 4.55, width: 2.0, sill: 0.41, head: 3.85, panes: 2, transom: 2.35 },
        ] },
        { id: 'a-e1', a: 'aSE', b: 'aE1', outside: 'right', cladding: 'siding' },
        { id: 'a-e2', a: 'aE1', b: 'aNE', outside: 'right', cladding: 'siding', openings: [
          { id: 'adu-win-e', kind: 'window', at: 4.2, width: 1.4, sill: 0.6, head: 2.6, panes: 2 },
        ] },
        { id: 'a-n', a: 'aNE', b: 'aNW', outside: 'right', cladding: 'siding', openings: [
          { id: 'adu-entry', kind: 'door', at: 2.05, width: 1.0, sill: 0, head: 2.45, canopy: true, glazed: true },
        ] },
        { id: 'a-w1', a: 'aNW', b: 'aW1', outside: 'right', cladding: 'siding' },
        { id: 'a-w2', a: 'aW1', b: 'aW2', outside: 'right', cladding: 'siding' },
        { id: 'a-w3', a: 'aW2', b: 'aSW', outside: 'right', cladding: 'siding', openings: [
          { id: 'adu-win-w', kind: 'window', at: 1.5, width: 1.8, sill: 0.41, head: 3.85, panes: 2, transom: 2.35 },
        ] },
        { id: 'a-i-living', a: 'aW1', b: 'aC1', thickness: 0.15 },
        { id: 'a-i-bath-e1', a: 'aC1', b: 'aC2', thickness: 0.15, openings: [
          { id: 'd-adu-bath', kind: 'door', at: 0.6, width: 0.75, sill: 0, head: 2.1, swing: 'in' },
        ] },
        { id: 'a-i-bath-e2', a: 'aC2', b: 'aC3', thickness: 0.15 },
        { id: 'a-i-bed-n', a: 'aC2', b: 'aE1', thickness: 0.15, openings: [
          { id: 'd-adu-bed', kind: 'door', at: 1.49, width: 0.85, sill: 0, head: 2.1 },
        ] },
        { id: 'a-i-bath-s', a: 'aW2', b: 'aC3', thickness: 0.15 },
      ],
      rooms: [
        { id: 'great', name: 'Great Room', kind: 'living', poly: ['wN2', 'kNE', 'laSE', 'fSE', 'gNE', 'gE1', 'gSE', 'gSW', 'hNE'], ceiling: 'vault' },
        { id: 'foyer', name: 'Foyer', kind: 'entry', poly: ['c1', 'c2', 'p1', 'fSE', 'laSE'], floor: 'stone', ceiling: 'vault' },
        { id: 'laundry', name: 'Laundry', kind: 'laundry', poly: ['cNW', 'c1', 'laSE', 'kNE'], floor: 'tile', ceilingHeight: 2.7 },
        { id: 'powder', name: 'Powder', kind: 'bath', poly: ['c2', 'c3', 'p2', 'p1'], floor: 'tile', ceilingHeight: 2.7 },
        { id: 'coat', name: 'Coat Closet', kind: 'closet', poly: ['c3', 'cNE', 'gNE', 'fSE', 'p1', 'p2'], floor: 'tile', ceilingHeight: 2.7 },
        { id: 'bed3', name: 'Bedroom 3', kind: 'bed', poly: ['wNW', 'wN3', 'b3a', 'hNW', 'hW1', 'wW1'], ceiling: 'vault', accent: '#9aa093' },
        { id: 'bath2', name: 'Bathroom 2', kind: 'bath', poly: ['wN3', 'wN2', 'hNE', 'hNW', 'b3a'], floor: 'tile', ceilingHeight: 2.7 },
        { id: 'bed2', name: 'Bedroom 2', kind: 'bed', poly: ['wW1', 'hW1', 'hW2', 'cl1', 'wW2'], ceiling: 'vault', accent: '#a39a8b' },
        { id: 'master', name: 'Primary Suite', kind: 'bed', poly: ['cl1', 'hW2', 'wS2', 'wS1', 'cl2'], ceiling: 'vault', accent: '#8b9384' },
        { id: 'mcloset', name: 'Primary Closet', kind: 'closet', poly: ['wW2', 'cl1', 'cl2', 'wW3'], ceilingHeight: 2.7 },
        { id: 'mbath', name: 'Primary Bath', kind: 'bath', poly: ['wW3', 'cl2', 'wS1', 'wSW'], floor: 'tile', ceilingHeight: 2.7 },
        { id: 'hallw', name: 'West Hall', kind: 'hall', poly: ['hNW', 'hNE', 'gSW', 'hS0'] },
        { id: 'halle', name: 'East Hall', kind: 'hall', poly: ['gE1', 'oN1', 'oW1', 'hE1', 'hE0', 'gSE'] },
        { id: 'office', name: 'Office', kind: 'office', poly: ['oN1', 'oNE', 'oE1', 'oW1'], ceiling: 'vault' },
        { id: 'gym', name: 'Gym', kind: 'gym', poly: ['oW1', 'oE1', 'oSE', 'oS1'], ceiling: 'vault' },
        { id: 'garage', name: '4-Car Garage', kind: 'garage', poly: ['gaNW', 'gaNE', 'gaSE', 'oNE', 'oN1', 'gE1', 'gNE', 'cNE'], floor: 'concrete', ceiling: 'vault' },
        { id: 'aliving', name: 'ADU Living', kind: 'living', poly: ['aNW', 'aNE', 'aE1', 'aC2', 'aC1', 'aW1'], ceiling: 'vault' },
        { id: 'abath', name: 'ADU Bathroom', kind: 'bath', poly: ['aW1', 'aC1', 'aC2', 'aC3', 'aW2'], floor: 'tile', ceilingHeight: 2.7 },
        { id: 'abed', name: 'ADU Bedroom 4', kind: 'bed', poly: ['aW2', 'aC3', 'aC2', 'aE1', 'aSE', 'aSW'], ceiling: 'vault', accent: '#a39a8b' },
      ],
    },
    {
      id: 'lower', name: 'Lower level', elevation: L, ceiling: 2.37,
      corners: {
        // west suite (bedroom 5)
        lNW: [-15.25, 2.75], lN1: [-13.6, 2.75], lN2: [-12.14, 2.75], lNE: [-6.04, 2.75],
        lE1: [-6.04, 5.99], lSE: [-6.04, 8.99], lS1: [-12.14, 8.99], lSW: [-15.25, 8.99],
        lWc: [-13.6, 4.45], lD1: [-12.14, 4.45], ls1: [-7.33, 2.75], ls2: [-7.33, 6.61], ls3: [-6.04, 6.61],
        lClosetNW: [-12.14, 3.56], lClosetNE: [-10.5, 3.56], lClosetSE: [-10.5, 5.38], lClosetSW: [-12.14, 5.38], lClosetEnd: [-11.32, 5.38],
        // east suite (bedroom 6)
        eNW: [-1.52, 5.99], eN1: [0.2, 5.99], eN2: [1.49, 5.99], eNE: [7.75, 5.99],
        eE1: [7.75, 8.99], eSE: [7.75, 12.0], eS1: [1.49, 12.0], eSW: [-1.52, 12.0],
        eWc: [0.2, 7.5], eD1: [1.49, 7.5], es1: [6.25, 5.99], es2: [6.25, 9.63], es3: [7.75, 9.63],
        eClosetNW: [1.49, 6.73], eClosetNE: [3.13, 6.73], eClosetSE: [3.13, 8.5], eClosetSW: [1.49, 8.5], eClosetEnd: [2.31, 8.5],
        // deck post
        pA: [-5.88, 12.26], pB: [-5.62, 12.26],
      },
      walls: [
        // ---- west suite ----
        { id: 'l-w5-s1', a: 'lSW', b: 'lS1', outside: 'right', cladding: 'metal', top: LT, openings: [
          { id: 'w5-win-bath', kind: 'window', at: 1.65, width: 1.8, sill: 0.41, head: 2.23, panes: 2 },
        ] },
        { id: 'l-w5-s2', a: 'lS1', b: 'lSE', outside: 'right', cladding: 'metal', top: LT, openings: [
          { id: 'w5-slider', kind: 'slider', at: 1.54, width: 2.0, sill: 0, head: 2.23, panes: 2 },
          { id: 'w5-win', kind: 'window', at: 4.55, width: 1.8, sill: 0.41, head: 2.23, panes: 2 },
        ] },
        { id: 'l-w5-e1', a: 'lSE', b: 'lE1', outside: 'right', cladding: 'metal', top: LT, openings: [
          { id: 'w5-patio-door', kind: 'door', at: 1.02, width: 0.95, sill: 0, head: 2.15 },
        ] },
        { id: 'l-w5-e2', a: 'lE1', b: 'lNE', outside: 'right', cladding: 'concrete', top: -0.14 },
        { id: 'l-w5-n1', a: 'lNE', b: 'lN2', outside: 'right', cladding: 'concrete', thickness: 0.5, top: -0.14 },
        { id: 'l-w5-n2', a: 'lN2', b: 'lN1', outside: 'right', cladding: 'concrete', thickness: 0.5, top: LT },
        { id: 'l-w5-n3', a: 'lN1', b: 'lNW', outside: 'right', cladding: 'concrete', thickness: 0.5, top: LT },
        { id: 'l-w5-w', a: 'lNW', b: 'lSW', outside: 'right', cladding: 'metal', thickness: 0.5, top: LT },
        { id: 'l-w5-div1', a: 'lN2', b: 'lD1', thickness: 0.15 },
        { id: 'l-w5-div2', a: 'lD1', b: 'lS1', thickness: 0.15, openings: [
          { id: 'o-w5-bath', kind: 'opening', at: 2.305, width: 1.3, sill: 0, head: 2.2 },
        ] },
        { id: 'l-w5-wc-w', a: 'lN1', b: 'lWc', thickness: 0.15 },
        { id: 'l-w5-wc-s', a: 'lWc', b: 'lD1', thickness: 0.15, openings: [
          { id: 'd-w5-wc', kind: 'door', at: 0.73, width: 0.75, sill: 0, head: 2.05, swing: 'in' },
        ] },
        { id: 'l-w5-closet-return', a: 'lClosetSW', b: 'lClosetEnd', thickness: 0.12, top: LT },
        // ---- covered patio under the deck ----
        { id: 'l-patio-n', a: 'lE1', b: 'eNW', outside: 'right', cladding: 'concrete', top: LT },
        { id: 'l-post', a: 'pA', b: 'pB', outside: 'right', cladding: 'metal', thickness: 0.16, top: -0.44 },
        // ---- east suite ----
        { id: 'l-e6-s1', a: 'eSW', b: 'eS1', outside: 'right', cladding: 'metal', top: LT, openings: [
          { id: 'e6-win-bath', kind: 'window', at: 1.52, width: 1.8, sill: 0.41, head: 2.23, panes: 2 },
        ] },
        { id: 'l-e6-s2', a: 'eS1', b: 'eSE', outside: 'right', cladding: 'metal', top: LT, openings: [
          { id: 'e6-slider', kind: 'slider', at: 1.51, width: 2.0, sill: 0, head: 2.23, panes: 2 },
          { id: 'e6-win', kind: 'window', at: 4.46, width: 1.8, sill: 0.41, head: 2.23, panes: 2 },
        ] },
        { id: 'l-e6-e1', a: 'eSE', b: 'eE1', outside: 'right', cladding: 'metal', thickness: 0.5, top: LT },
        { id: 'l-e6-e2', a: 'eE1', b: 'eNE', outside: 'right', cladding: 'concrete', thickness: 0.5, top: -0.14 },
        { id: 'l-e6-n', a: 'eNE', b: 'eNW', outside: 'right', cladding: 'concrete', top: -0.14 },
        { id: 'l-e6-w', a: 'eNW', b: 'eSW', outside: 'right', cladding: 'metal', top: LT },
        { id: 'l-e6-div1', a: 'eN2', b: 'eD1', thickness: 0.15 },
        { id: 'l-e6-div2', a: 'eD1', b: 'eS1', thickness: 0.15, openings: [
          { id: 'o-e6-bath', kind: 'opening', at: 2.22, width: 1.3, sill: 0, head: 2.2 },
        ] },
        { id: 'l-e6-wc-w', a: 'eN1', b: 'eWc', thickness: 0.15 },
        { id: 'l-e6-wc-s', a: 'eWc', b: 'eD1', thickness: 0.15, openings: [
          { id: 'd-e6-wc', kind: 'door', at: 0.645, width: 0.75, sill: 0, head: 2.05, swing: 'in' },
        ] },
        { id: 'l-e6-closet-return', a: 'eClosetSW', b: 'eClosetEnd', thickness: 0.12, top: LT },
      ],
      rooms: [
        { id: 'w5bed', name: 'Bedroom 5', kind: 'bed', poly: ['lN2', 'ls1', 'ls2', 'ls3', 'lSE', 'lS1', 'lClosetSW', 'lClosetSE', 'lClosetNE', 'lClosetNW'], accent: '#8a9479' },
        { id: 'w5stairs', name: 'West Stairwell', kind: 'hall', poly: ['ls1', 'lNE', 'ls3', 'ls2'], ceiling: 'open' },
        { id: 'w5closet', name: 'Suite 5 Dressing Closet', kind: 'closet', poly: ['lClosetNW', 'lClosetNE', 'lClosetSE', 'lClosetSW'] },
        { id: 'w5bath', name: 'Suite 5 Bath', kind: 'bath', poly: ['lNW', 'lN1', 'lWc', 'lD1', 'lS1', 'lSW'], floor: 'tile' },
        { id: 'w5wc', name: 'WC 1', kind: 'bath', poly: ['lN1', 'lN2', 'lD1', 'lWc'], floor: 'tile' },
        { id: 'e6bed', name: 'Bedroom 6', kind: 'bed', poly: ['eN2', 'es1', 'es2', 'es3', 'eSE', 'eS1', 'eClosetSW', 'eClosetSE', 'eClosetNE', 'eClosetNW'], accent: '#a39a8b' },
        { id: 'e6stairs', name: 'East Stairwell', kind: 'hall', poly: ['es1', 'eNE', 'es3', 'es2'], ceiling: 'open' },
        { id: 'e6closet', name: 'Suite 6 Dressing Closet', kind: 'closet', poly: ['eClosetNW', 'eClosetNE', 'eClosetSE', 'eClosetSW'] },
        { id: 'e6bath', name: 'Suite 6 Bath', kind: 'bath', poly: ['eNW', 'eN1', 'eWc', 'eD1', 'eS1', 'eSW'], floor: 'tile' },
        { id: 'e6wc', name: 'WC 2', kind: 'bath', poly: ['eN1', 'eN2', 'eD1', 'eWc'], floor: 'tile' },
      ],
      stairs: [
        { id: 'stair-w', from: [-6.76, 6.61], to: [-6.76, 2.99], width: 1.14, rail: 'left' },
        { id: 'stair-e', from: [6.84, 9.63], to: [6.84, 6.07], width: 1.17, rail: 'left' },
      ],
    },
  ],
  roofDetails: {
    'roof-west-n': { services: [{ kind: 'vent', at: [-0.5, -0.8] }, { kind: 'drain', at: [-2.35, -3.7] }] },
    'roof-great-e': { services: [{ kind: 'condenser', at: [-1.4, -1.95] }, { kind: 'vent', at: [1.7, 0.75] }, { kind: 'drain', at: [3.5, 3.0] }] },
  },
  roofs: [
    // west bedroom wing (+14'-3")
    { id: 'roof-west-n', kind: 'flat', x: -9.09, z: -1.565, w: 6.1, d: 9.11, eave: 4.04, ridge: 4.04, dir: 's', thickness: 0.3, soffit: 'white',
      overhang: { n: 0.35, s: 0, e: 0, w: 0.35 } },
    { id: 'roof-west-s', kind: 'flat', x: -9.09, z: 4.49, w: 6.1, d: 3.0, eave: 4.04, ridge: 4.04, dir: 's', thickness: 0.3, soffit: 'white',
      overhang: { n: 0, s: 0.35, e: 0.3, w: 0.35 } },
    // great room (+15'-7"), the kitchen's corner and the entry block
    { id: 'roof-great-w', kind: 'flat', x: -4.535, z: -1.565, w: 3.01, d: 9.11, eave: 4.45, ridge: 4.45, dir: 's', thickness: 0.3,
      overhang: { n: 0.3, s: 0.5, e: 0, w: 0.2 } },
    { id: 'roof-great-e', kind: 'flat', x: 1.525, z: -1.565, w: 9.11, d: 9.11, eave: 4.45, ridge: 4.45, dir: 's', thickness: 0.3,
      overhang: { n: 0, s: 0.5, e: 0.2, w: 0 } },
    { id: 'roof-entry', kind: 'flat', x: 1.525, z: -7.62, w: 9.11, d: 3.0, eave: 4.46, ridge: 4.46, dir: 's', thickness: 0.3,
      overhang: { n: 0.8, s: 0, e: 0.2, w: 0.3 } },
    // office / gym wing (+14'-3")
    { id: 'roof-office-n', kind: 'flat', x: 9.13, z: -0.09, w: 6.1, d: 6.06, eave: 4.04, ridge: 4.04, dir: 's', thickness: 0.3, soffit: 'white',
      overhang: { n: 0.2, s: 0, e: 0.35, w: 0 } },
    { id: 'roof-office-s', kind: 'flat', x: 9.13, z: 5.99, w: 6.1, d: 6.0, eave: 4.04, ridge: 4.04, dir: 's', thickness: 0.3, soffit: 'white',
      overhang: { n: 0, s: 0.35, e: 0.35, w: 0.3 } },
    // garage (+12'-8")
    { id: 'roof-garage-w', kind: 'flat', x: 9.13, z: -6.505, w: 6.1, d: 6.77, eave: 3.56, ridge: 3.56, dir: 's', thickness: 0.3, flatSurface: 'gravel',
      overhang: { n: 0.3, s: 0, e: 0, w: 0 } },
    { id: 'roof-garage-e', kind: 'flat', x: 16.88, z: -6.505, w: 9.4, d: 6.77, eave: 3.56, ridge: 3.56, dir: 's', thickness: 0.3, flatSurface: 'gravel',
      overhang: { n: 0.3, s: 0.3, e: 0.3, w: 0 } },
    // ADU (+14'-3")
    { id: 'roof-adu', kind: 'shed', x: aduRoofX, z: aduRoofZ, rot: ADU_YAW, w: 6.0, d: 8.9, eave: 3.93, ridge: 4.04, dir: 's', thickness: 0.3,
      overhang: { n: 0.35, s: 0.35, e: 0.35, w: 0.35 } },
    // lower-level roofs (T/O -0'-8"... flush with the pad) beside and below the wings
    { id: 'roof-low-w', kind: 'flat', x: -13.695, z: 5.87, w: 3.11, d: 6.24, eave: LT, ridge: LT, dir: 's', thickness: 0.29,
      overhang: { n: 0.25, s: 0.32, e: 0, w: 0.25 } },
    { id: 'roof-low-s', kind: 'flat', x: -9.09, z: 7.49, w: 6.1, d: 3.0, eave: LT, ridge: LT, dir: 's', thickness: 0.29,
      overhang: { n: 0, s: 0.32, e: 0.16, w: 0 } },
    { id: 'roof-low-e', kind: 'flat', x: 6.835, z: 10.495, w: 1.83, d: 3.01, eave: LT, ridge: LT, dir: 's', thickness: 0.29,
      overhang: { n: 0, s: 0.42, e: 0.25, w: 0 } },
  ],
  platforms: [
    { id: 'deck', level: 'main', poly: [[-6.04, 2.99], [6.08, 2.99], [6.08, 8.99], [6.08, 12.42], [-4.01, 12.42], [-5.29, 12.42], [-6.04, 12.42], [-6.04, 5.99]], top: -0.02,
      material: 'deck', thickness: 0.37, railings: [2, 3, 5, 6], railingStyle: 'horizontal',
      stairs: [{ from: [-4.65, 12.42], to: [-4.65, 16.7], width: 1.22, railing: 'both' }] },
    { id: 'covered-patio', level: 'lower', poly: [[-6.03, 5.99], [-1.51, 5.99], [-1.51, 12.42], [-6.03, 12.42]], top: PATIO, thickness: 0.19, material: 'concrete' },
    { id: 'west-terrace', level: 'lower', poly: [[-15.25, 8.99], [-6.03, 8.99], [-6.03, 12.45], [-15.25, 12.45]], top: PATIO, thickness: 0.20, material: 'pavers' },
    { id: 'east-terrace', level: 'lower', poly: [[-1.51, 12.0], [7.75, 12.0], [7.75, 14.1], [-1.51, 14.1]], top: PATIO, thickness: 0.20, material: 'pavers' },
    { id: 'stair-landing', level: 'lower', poly: [[-5.62, 16.37], [-3.68, 16.37], [-3.68, 17.78], [-5.62, 17.78]], top: -2.91, thickness: 0.24, material: 'concrete' },
    { id: 'stoop', poly: [[0.02, -10.42], [2.02, -10.42], [2.02, -9.12], [0.02, -9.12]], top: -0.03, material: 'concrete' },
    { id: 'adu-stoop', poly: [[-19.17, -9.05], [-17.24, -9.05], [-17.24, -7.85], [-19.17, -7.85]].map(([x, z]) => aduPoint([x, z])), top: -0.03, material: 'concrete' },
  ],
  furniture: [
    // ---- great room: kitchen ----
    { id: 'krun', type: 'kitchenRun', x: -3.55, z: -5.63, rot: 0, p: { len: 4.5, sinkAt: 0.4, rangeAt: -1.3, uppers: 'cabinets' } },
    { id: 'pantry', type: 'wardrobe', x: -5.56, z: -3.9, rot: 90, p: { len: 2.0 } },
    { id: 'island', type: 'island', x: -3.55, z: -2.75, rot: 90, p: { len: 2.8, seats: 4 } },
    { id: 'stool1', type: 'barStool', x: -2.7, z: -3.8, rot: -90 },
    { id: 'stool2', type: 'barStool', x: -2.7, z: -3.15, rot: -90 },
    { id: 'stool3', type: 'barStool', x: -2.7, z: -2.5, rot: -90 },
    { id: 'stool4', type: 'barStool', x: -2.7, z: -1.85, rot: -90 },
    { id: 'kpend1', type: 'pendant', x: -3.55, z: -3.45, y: 'ceiling', p: { style: 'cone', drop: 2.5 } },
    { id: 'kpend2', type: 'pendant', x: -3.55, z: -2.05, y: 'ceiling', p: { style: 'cone', drop: 2.5 } },
    // ---- great room: dining for eight by the west window ----
    { id: 'dining', type: 'diningSet', x: -3.2, z: 0.95, rot: 0, p: { len: 2.6, wid: 1.0, chairs: 8, ends: false } },
    { id: 'dpend1', type: 'pendant', x: -3.85, z: 0.95, y: 'ceiling', p: { style: 'globe', drop: 2.65, dia: 0.5 } },
    { id: 'dpend2', type: 'pendant', x: -2.55, z: 0.95, y: 'ceiling', p: { style: 'globe', drop: 2.65, dia: 0.5 } },
    { id: 'dart', type: 'art', x: -5.86, z: 0.95, y: 1.45, rot: 90, p: { centerY: 1.45, w: 1.6, h: 1.0, seed: 4 } },
    // ---- great room: sofa group round the fireplace ----
    { id: 'fire', type: 'fireplace', x: 3.55, z: -5.86, rot: 0, p: { len: 2.4, h: 2.7 } },
    { id: 'lrug', type: 'rug', x: 3.55, z: -3.5, p: { len: 3.6, wid: 2.9 } },
    { id: 'sofa', type: 'sofa', x: 3.75, z: -2.30, rot: 195, p: { style: 'track', len: 2.6, legs: true, tailored: true } },
    { id: 'ctable', type: 'coffeeTable', x: 3.55, z: -3.65, rot: 0, p: { style: 'plinth', shape: 'rect', material: 'stone', len: 1.3, wid: 0.7 } },
    { id: 'chairL', type: 'armchair', x: 1.64, z: -2.45, rot: 119, p: { style: 'track', fabricFinish: 'olive', legs: true } },
    { id: 'chairR', type: 'armchair', x: 4.98, z: -3.67, rot: -127, p: { style: 'track', fabricFinish: 'olive', legs: true } },
    { id: 'living-art', type: 'art', x: 3.02, z: 2.83, y: 1.04, rot: 180, p: { w: 0.85, h: 0.98, seed: 17 } },
    { id: 'flamp', type: 'floorLamp', x: 5.55, z: -1.7 },
    // ---- great room: reading corner by the east window ----
    { id: 'reading-rug', type: 'rug', x: 4.55, z: 1.62, p: { len: 2.45, wid: 1.85 } },
    { id: 'lounge1', type: 'model:lounge_chair', x: 3.85, z: 1.85, rot: 160 },
    { id: 'lounge2', type: 'model:lounge_chair', x: 5.25, z: 1.85, rot: 200 },
    { id: 'ltable', type: 'coffeeTable', x: 4.55, z: 1.15, p: { shape: 'round' } },
    { id: 'gplant1', type: 'plantPot', x: -5.5, z: 2.45, p: { h: 1.7 } },
    // ---- foyer, laundry, powder, coat closet ----
    { id: 'fbench', type: 'bench', x: -0.5, z: -8.4, rot: 90, p: { len: 1.0 } },
    { id: 'fart', type: 'art', x: 1.73, z: -8.3, y: 1.25, rot: -90, p: { centerY: 1.45, w: 0.8, h: 1.0, seed: 6 } },
    { id: 'fpend', type: 'pendant', x: 0.52, z: -7.6, y: 'ceiling', p: { style: 'globe', drop: 2.2, dia: 0.45 } },
    { id: 'lrun', type: 'kitchenRun', x: -2.55, z: -7.6, rot: 90, p: { len: 2.4, fridge: false, range: false, uppers: 'cabinets', sinkAt: 0.5 } },
    { id: 'pvan', type: 'vanity', x: 2.12, z: -8.54, rot: 90, p: { len: 0.7, sinks: 1, depth: 0.45 } },
    { id: 'ptoilet', type: 'toilet', x: 3.12, z: -8.62, rot: 0 },
    { id: 'cward', type: 'wardrobe', x: 4.7, z: -8.65, rot: 0, p: { len: 2.4 } },
    { id: 'cbench', type: 'bench', x: 4.0, z: -6.39, rot: 180, p: { len: 1.2 } },
    // ---- bedroom 3 ----
    { id: 'b3bed', type: 'bed', x: -10.82, z: -4.1, rot: 90, p: { size: 'queen', style: 'wood' } },
    { id: 'b3ns1', type: 'nightstand', x: -11.78, z: -5.25, rot: 90, p: { w: 0.45 } },
    { id: 'b3ns2', type: 'nightstand', x: -11.78, z: -2.95, rot: 90, p: { w: 0.45 } },
    { id: 'b3lamp1', type: 'tableLamp', x: -11.78, z: -5.25, y: 0.52 },
    { id: 'b3lamp2', type: 'tableLamp', x: -11.78, z: -2.95, y: 0.52 },
    { id: 'b3dresser', type: 'dresser', x: -8.41, z: -4.6, rot: -90 },
    { id: 'b3rug', type: 'rug', x: -10.3, z: -4.1, rot: 90, p: { len: 2.6, wid: 2.0 } },
    { id: 'b3art', type: 'art', x: -11.97, z: -4.1, y: 1.45, rot: 90, p: { centerY: 1.64, w: 1.2, h: 0.7, seed: 2 } },
    // ---- bathroom 2 ----
    { id: 'b2shower', type: 'shower', x: -7.56, z: -5.51, rot: 0, p: { w: 0.9, d: 0.9 } },
    { id: 'b2toilet', type: 'toilet', x: -6.6, z: -5.62, rot: 0 },
    { id: 'b2van', type: 'vanity', x: -7.75, z: -3.99, rot: 90, p: { len: 0.8, sinks: 1 } },
    // ---- bedroom 2 ----
    { id: 'b2bed', type: 'bed', x: -9.8, z: -0.835, rot: 0, p: { size: 'queen', style: 'wood' } },
    { id: 'b2ns1', type: 'nightstand', x: -10.96, z: -1.795, rot: 0, p: { w: 0.45 } },
    { id: 'b2ns2', type: 'nightstand', x: -8.64, z: -1.795, rot: 0, p: { w: 0.45 } },
    { id: 'b2lamp1', type: 'tableLamp', x: -10.96, z: -1.795, y: 0.52 },
    { id: 'b2lamp2', type: 'tableLamp', x: -8.64, z: -1.795, y: 0.52 },
    { id: 'b2dresser', type: 'dresser', x: -11.74, z: 0.4, rot: 90 },
    { id: 'b2rug', type: 'rug', x: -9.8, z: -0.3, p: { len: 2.4, wid: 1.8 } },
    { id: 'b2art', type: 'art', x: -9.8, z: -1.99, y: 1.45, rot: 0, p: { centerY: 1.64, w: 1.2, h: 0.7, seed: 9 } },
    // ---- master bedroom, closet, bath ----
    { id: 'mbed', type: 'bed', x: -8.725, z: 3.9, rot: -90, p: { size: 'queen', style: 'wood' } },
    { id: 'mns1', type: 'nightstand', x: -7.765, z: 2.76, rot: -90, p: { w: 0.45 } },
    { id: 'mns2', type: 'nightstand', x: -7.765, z: 5.04, rot: -90, p: { w: 0.45 } },
    { id: 'mlamp1', type: 'tableLamp', x: -7.765, z: 2.76, y: 0.52 },
    { id: 'mlamp2', type: 'tableLamp', x: -7.765, z: 5.04, y: 0.52 },
    { id: 'mrug', type: 'rug', x: -8.9, z: 3.9, rot: 90, p: { len: 2.6, wid: 2.0 } },
    { id: 'mart', type: 'art', x: -7.57, z: 3.9, y: 1.45, rot: -90, p: { w: 1.4, h: 0.7, seed: 8 } },
    { id: 'mshelf', type: 'shelving', x: -11.81, z: 2.02, rot: 90, p: { len: 1.3 } },
    { id: 'mshower', type: 'shower', x: -11.39, z: 5.37, rot: 180, p: { w: 1.1, d: 0.9 } },
    { id: 'mtoilet', type: 'toilet', x: -11.63, z: 4.04, rot: 90 },
    { id: 'mvan', type: 'vanity', x: -11.71, z: 3.37, rot: 90, p: { len: 0.7, sinks: 1 } },
    // ---- halls ----
    { id: 'hwart', type: 'art', x: -6.21, z: 1.9, y: 1.35, rot: -90, p: { centerY: 1.45, w: 0.8, h: 1.0, seed: 11 } },
    { id: 'hwrug', type: 'rug', x: -6.77, z: -1.2, rot: 90, p: { len: 2.6, wid: 0.8 } },
    { id: 'heart', type: 'art', x: 7.41, z: 1.8, y: 1.35, rot: -90, p: { centerY: 1.45, w: 0.9, h: 1.1, seed: 3 } },
    // ---- office ----
    { id: 'odesk', type: 'desk', x: 11.15, z: 1.6, rot: -90, p: { len: 1.6 } },
    { id: 'osofa', type: 'sofa', x: 9.6, z: -2.47, rot: 0, p: { len: 2.4 } },
    { id: 'otable', type: 'coffeeTable', x: 9.6, z: -1.35, rot: 0 },
    { id: 'ochair', type: 'armchair', x: 9.6, z: 0.05, rot: 180 },
    { id: 'orug', type: 'rug', x: 9.6, z: -1.3, p: { len: 2.6, wid: 2.0 } },
    { id: 'oshelf1', type: 'shelving', x: 7.79, z: -1.85, rot: 90, p: { len: 1.4 } },
    { id: 'oshelf2', type: 'shelving', x: 7.79, z: 1.85, rot: 90, p: { len: 1.4 } },
    { id: 'oplant', type: 'plantPot', x: 11.7, z: -2.65, p: { h: 1.5 } },
    { id: 'olamp', type: 'floorLamp', x: 11.75, z: 0.4 },
    // ---- gym ----
    { id: 'gtv', type: 'mediaConsole', x: 10.0, z: 3.23, rot: 0, p: { tv: true, len: 1.8 } },
    { id: 'grug', type: 'rug', x: 10.0, z: 5.6, p: { len: 2.4, wid: 1.6 } },
    { id: 'gbench', type: 'bench', x: 10.0, z: 7.6, rot: 0, p: { len: 1.3 } },
    { id: 'gshelf', type: 'shelving', x: 7.79, z: 6.6, rot: 90, p: { len: 1.6 } },
    { id: 'gplant', type: 'plantPot', x: 11.7, z: 8.45, p: { h: 1.4 } },
    { id: 'glamp', type: 'floorLamp', x: 8.0, z: 8.45 },
    // ---- garage ----
    { id: 'gashelf1', type: 'shelving', x: 21.25, z: -8.0, rot: -90, p: { len: 2.0 } },
    { id: 'gashelf2', type: 'shelving', x: 21.25, z: -5.4, rot: -90, p: { len: 2.0 } },
    // ---- ADU ----
    ...aduFurniture([
      { id: 'asofa', type: 'sofa', x: -20.6, z: -4.67, rot: 180, p: { len: 2.2 } },
      { id: 'atable', type: 'coffeeTable', x: -20.6, z: -6.1, rot: 0 },
      { id: 'atv', type: 'mediaConsole', x: -20.6, z: -7.48, rot: 0, p: { tv: true, len: 1.8 } },
      { id: 'arug', type: 'rug', x: -20.6, z: -6.0, p: { len: 2.4, wid: 1.8 } },
      { id: 'akitchen', type: 'kitchenRun', x: -16.64, z: -4.3, rot: -90, p: { len: 2.4, uppers: 'cabinets' } },
      { id: 'adtable', type: 'diningTable', x: -17.15, z: -6.7, rot: 90, p: { len: 0.9, wid: 0.8 } },
      { id: 'adchair1', type: 'diningChair', x: -17.15, z: -7.4, rot: 0 },
      { id: 'adchair2', type: 'diningChair', x: -17.15, z: -5.95, rot: 180 },
      { id: 'abed', type: 'bed', x: -20.6, z: -0.665, rot: 0, p: { size: 'queen', style: 'wood' } },
      { id: 'ans1', type: 'nightstand', x: -21.74, z: -1.625, rot: 0, p: { w: 0.45 } },
      { id: 'ans2', type: 'nightstand', x: -19.46, z: -1.625, rot: 0, p: { w: 0.45 } },
      { id: 'alamp1', type: 'tableLamp', x: -21.74, z: -1.625, y: 0.52 },
      { id: 'alamp2', type: 'tableLamp', x: -19.46, z: -1.625, y: 0.52 },
      { id: 'award', type: 'wardrobe', x: -16.62, z: -0.85, rot: -90, p: { len: 2.2 } },
      { id: 'aart', type: 'art', x: -20.6, z: -1.82, y: 1.45, rot: 0, p: { centerY: 1.45, w: 1.2, h: 0.7, seed: 5 } },
      { id: 'ashower', type: 'shower', x: -21.49, z: -3.57, rot: 0, p: { w: 1.0, d: 0.9 } },
      { id: 'atoilet', type: 'toilet', x: -20.4, z: -2.33, rot: 180 },
      { id: 'avan', type: 'vanity', x: -21.45, z: -2.24, rot: 180, p: { len: 0.9, sinks: 1 } },
    ]),
    // ---- lower suite 5 (west) ----
    { id: 'w5bed', type: 'bed', x: -9.4, z: 4.16, rot: 0, level: 'lower', p: { size: 'king', style: 'wood' } },
    { id: 'w5ns1', type: 'nightstand', x: -10.71, z: 3.2, rot: 0, level: 'lower', p: { w: 0.45 } },
    { id: 'w5ns2', type: 'nightstand', x: -8.09, z: 3.2, rot: 0, level: 'lower', p: { w: 0.45 } },
    { id: 'w5lamp1', type: 'tableLamp', x: -10.71, z: 3.2, y: L + 0.52, level: 'lower' },
    { id: 'w5lamp2', type: 'tableLamp', x: -8.09, z: 3.2, y: L + 0.52, level: 'lower' },
    { id: 'w5ward', type: 'wardrobe', x: -11.75, z: 4.43, rot: 90, level: 'lower', p: { len: 1.5 } },
    { id: 'w5bench', type: 'bench', x: -9.4, z: 5.5, rot: 0, level: 'lower', p: { len: 1.3 } },
    { id: 'w5rug', type: 'rug', x: -9.4, z: 4.9, level: 'lower', p: { len: 3.0, wid: 2.4 } },
    { id: 'w5art', type: 'art', x: -9.4, z: 3.01, y: L + 1.45, rot: 0, level: 'lower', p: { centerY: 1.64, w: 1.5, h: 0.7, seed: 7 } },
    { id: 'w5lounge1', type: 'model:lounge_chair', x: -9.45, z: 7.45, rot: 160, level: 'lower' },
    { id: 'w5lounge2', type: 'model:lounge_chair', x: -7.68, z: 7.45, rot: 200, level: 'lower' },
    { id: 'w5table', type: 'coffeeTable', x: -8.56, z: 7.95, level: 'lower', p: { shape: 'round' } },
    { id: 'w5shower', type: 'shower', x: -14.45, z: 3.46, rot: 0, level: 'lower', p: { w: 1.1, d: 0.9 } },
    { id: 'w5van', type: 'vanity', x: -14.73, z: 5.6, rot: 90, level: 'lower', p: { len: 1.8, sinks: 2 } },
    { id: 'w5tub', type: 'tub', x: -13.75, z: 8.42, rot: 180, level: 'lower' },
    { id: 'w5toilet', type: 'toilet', x: -12.87, z: 3.35, rot: 0, level: 'lower' },
    // ---- lower suite 6 (east) ----
    { id: 'e6bed', type: 'bed', x: 4.22, z: 7.31, rot: 0, level: 'lower', p: { size: 'king', style: 'wood' } },
    { id: 'e6ns1', type: 'nightstand', x: 2.91, z: 6.35, rot: 0, level: 'lower', p: { w: 0.45 } },
    { id: 'e6ns2', type: 'nightstand', x: 5.53, z: 6.35, rot: 0, level: 'lower', p: { w: 0.45 } },
    { id: 'e6lamp1', type: 'tableLamp', x: 2.91, z: 6.35, y: L + 0.52, level: 'lower' },
    { id: 'e6lamp2', type: 'tableLamp', x: 5.53, z: 6.35, y: L + 0.52, level: 'lower' },
    { id: 'e6ward', type: 'wardrobe', x: 1.88, z: 7.6, rot: 90, level: 'lower', p: { len: 1.5 } },
    { id: 'e6bench', type: 'bench', x: 4.22, z: 8.65, rot: 0, level: 'lower', p: { len: 1.3 } },
    { id: 'e6rug', type: 'rug', x: 4.22, z: 8.0, level: 'lower', p: { len: 3.0, wid: 2.4 } },
    { id: 'e6art', type: 'art', x: 4.22, z: 6.16, y: L + 1.45, rot: 0, level: 'lower', p: { centerY: 1.64, w: 1.5, h: 0.7, seed: 12 } },
    { id: 'e6lounge1', type: 'model:lounge_chair', x: 5.15, z: 10.85, rot: 160, level: 'lower' },
    { id: 'e6lounge2', type: 'model:lounge_chair', x: 6.95, z: 10.85, rot: 200, level: 'lower' },
    { id: 'e6table', type: 'coffeeTable', x: 6.05, z: 11.15, level: 'lower', p: { shape: 'round' } },
    { id: 'e6shower', type: 'shower', x: -0.81, z: 6.61, rot: 0, level: 'lower', p: { w: 1.1, d: 0.9 } },
    { id: 'e6van', type: 'vanity', x: -1.09, z: 8.9, rot: 90, level: 'lower', p: { len: 1.8, sinks: 2 } },
    { id: 'e6tub', type: 'tub', x: 0.05, z: 11.42, rot: 180, level: 'lower' },
    { id: 'e6toilet', type: 'toilet', x: 0.845, z: 6.5, rot: 0, level: 'lower' },
    // ---- covered patio between the suites ----
    { id: 'psofa', type: 'outdoorSofa', x: -2.12, z: 8.9, rot: -90, level: 'lower', p: { len: 2.1 } },
    { id: 'pchair1', type: 'outdoorChair', x: -4.55, z: 8.3, rot: 90, level: 'lower' },
    { id: 'pchair2', type: 'outdoorChair', x: -4.55, z: 9.5, rot: 90, level: 'lower' },
    { id: 'ptable', type: 'outdoorCoffeeTable', x: -3.35, z: 8.9, rot: 90, level: 'lower' },
    { id: 'purn', type: 'planterUrn', x: -4.6, z: 11.6, level: 'lower', p: { h: 0.8, seed: 3 } },
    // ---- deck ----
    { id: 'ddining', type: 'diningSet', x: -3.5, z: 7.3, rot: 90, p: { len: 2.6, wid: 1.0, chairs: 8, ends: false } },
    { id: 'sun-lounger-1', type: 'sunLounger', x: 1.85, z: 6.85, rot: -17 },
    { id: 'sun-lounger-2', type: 'sunLounger', x: 3.43, z: 7.32, rot: -17 },
    { id: 'deck-spa', type: 'hotTub', x: 4.15, z: 10.58, p: { w: 2.3, d: 2.15 } },
    { id: 'durn1', type: 'planterUrn', x: -5.1, z: 3.95, p: { h: 0.9, seed: 5 } },
    // ---- outside ----
    { id: 'eurn', type: 'planterUrn', x: 2.65, z: -9.95, p: { h: 0.8, seed: 7 } },
    { id: 'ac', type: 'model:aircon', x: 22.3, z: -1.0, rot: 90 },
  ],
  lights: [
    { id: 'dl-kitchen', kind: 'downlight', pos: [-3.5, 4.4, -4.2], interior: true },
    { id: 'dl-dining', kind: 'downlight', pos: [-3.2, 4.4, 0.9], interior: true },
    { id: 'dl-living', kind: 'downlight', pos: [3.9, 4.4, -3.4], interior: true },
    { id: 'dl-lounge', kind: 'downlight', pos: [4.5, 4.4, 1.4], interior: true },
    { id: 'dl-foyer', kind: 'downlight', pos: [0.5, 4.4, -7.6], interior: true },
    { id: 'dl-bed3', kind: 'downlight', pos: [-10.2, 3.98, -4.1], interior: true },
    { id: 'dl-bed2', kind: 'downlight', pos: [-9.8, 3.98, -0.4], interior: true },
    { id: 'dl-master', kind: 'downlight', pos: [-9.1, 3.98, 3.9], interior: true },
    { id: 'dl-hallw', kind: 'downlight', pos: [-6.8, 2.95, -0.5], interior: true },
    { id: 'dl-halle', kind: 'downlight', pos: [6.8, 2.95, 1.5], interior: true },
    { id: 'dl-office', kind: 'downlight', pos: [9.8, 3.98, 0.0], interior: true },
    { id: 'dl-gym', kind: 'downlight', pos: [9.8, 3.98, 6.0], interior: true },
    { id: 'dl-garage', kind: 'downlight', pos: [13.8, 3.5, -6.5], interior: true },
    { id: 'dl-adu', kind: 'downlight', pos: [aduLivingX, 3.97, aduLivingZ], interior: true },
    { id: 'dl-adu-bed', kind: 'downlight', pos: [aduBedroomX, 3.91, aduBedroomZ], interior: true },
    { id: 'dl-suite5', kind: 'downlight', pos: [-9.5, L + 2.35, 5.5], interior: true },
    { id: 'dl-suite6', kind: 'downlight', pos: [3.9, L + 2.35, 9.0], interior: true },
    { id: 'dl-patio', kind: 'downlight', pos: [-3.78, -0.41, 9.0] },
    { id: 'dl-entry', kind: 'downlight', pos: [1.02, 4.4, -9.8] },
  ],
  variants: standardVariants(
    { label: 'Charred timber', slot: 'secondary', finish: 'charred:carbon' },
    { standard: 'Membrane', alternate: 'Gravel', changes: { 'roof-great-w': { flatSurface: 'gravel' }, 'roof-great-e': { flatSurface: 'gravel' } } },
    ['island', 'stool1', 'stool2', 'stool3', 'stool4'],
  ),
  hotspots: [
    { id: 'canyon-deck', level: 'main', position: [-2.7, 1.3, 10.3], kind: 'view', view: 'deckwalk',
      title: 'Deck above the canyon', body: 'The deck extends the main living level outdoors above the lower guest suites.' },
    { id: 'great-room-slider', level: 'main', room: 'great', position: [0.02, 1.65, 3.25], kind: 'view', view: 'great',
      title: 'Great-room slider', body: 'A five metre sliding door opens from the cedar great room onto the deck.' },
  ],
  views: [
    { id: 'hero', name: 'Walk-out', mode: 'orbit', pos: [-13, 0.05, 36], target: [-4.2, 0.45, 4.2], fov: 47, fitHouseInPortrait: true },
    { id: 'front', name: 'Entry', mode: 'orbit', pos: [7.5, 4.2, -40], target: [2.0, 1.75, -8.2], fov: 51 },
    { id: 'deckview', name: 'Deck', mode: 'orbit', pos: [19, 5.8, 29], target: [-0.9, 0.5, 5.0], fov: 48 },
    { id: 'aerial', name: 'Aerial', mode: 'orbit', pos: [25, 54, -49], target: [-0.8, 0.5, 8], fov: 49 },
    listingView('great', 'Great Room', 0, [5.45, -5.08, 1.27, 0.78, 50, 0.073],
      [5.42, -5.16, 1.56, 0.6, 60, 0.075]),
    listingView('kitchen', 'Kitchen', 0, [-0.26, 0.44, -3.5, -4.05, 50, 0.085],
      [-1.72, -1.30, -3.80, -3.26, 52, 0.025]),
    listingView('master', 'Primary Suite', 0, [-9.77, 1.84, -8.5, 4.38, 52, 0.08],
      [-9.57, 1.91, -8.35, 4.2, 63, 0.09]),
    listingView('suite', 'Lower Suite', L, [3.23, 10.47, 4.39, 7.55, 50, 0.11],
      [3.29, 10.33, 4.44, 7.46, 60, 0.112]),
    listingView('deckwalk', 'On the Deck', -0.02, [-1.40, 8.88, 1.01, 10.77, 53, 0.115],
      [-1.10, 9.08, 1.05, 10.82, 55, 0.05], 1.34),
    listingView('halle', 'East Hall', 0, [6.77, 1.57, 3.50, 0.25, 52, 0.02],
      [6.75, 1.57, 3.60, 0.28, 55, 0.025]),
    listingView('e6stairs', 'East Stairwell', L, [6.83, 9.51, 6.84, 6.12, 52, 0.02, -0.85],
      [6.83, 9.51, 6.84, 6.12, 47, 0.02, -0.85], 1.55),
  ],
}
