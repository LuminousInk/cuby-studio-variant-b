// Per-room-kind layout templates: the interior-design rules of a bedroom, living room, office and dining room,
// written as solver constraints (the role Holodeck's LLM constraint plan plays in floor_objects.py, here fixed rules).
//
//  bedroom — bed headboard on the longest solid wall (not under a window, foot not pointing out of the door), a
//            walkable side; nightstands flush on both sides; bench at the foot when the room allows; dresser opposite
//            or beside the bed, a desk with its own approach space; rug under the lower 2/3 of the bed.
//  living  — sofa facing the focal point (fireplace / media console, else the main window), 1.8–3.2 m from it and
//            centred on it; coffee table 0.45 m in front; one or two lounge chairs angled in at the ends of the group;
//            a rug anchoring the group; floor lamp beside the sofa; plants in corners.
//  office  — desk facing into the room or perpendicular to a window, with access behind its integrated chair.
//  dining  — table free-standing with 0.9 m all round (chairs pulled out), pendant re-centred over it, chairs all
//            round it (placed with the table by relayout.ts).
// Fixed and plumbing items are not in the inventory: they are obstacles and focal targets.
import { FRONT_ACCESS } from '../model/lint'
import type { FurnitureItem, RoomKind } from '../model/spec'
import type { Constraint, LocalBox, SolverObject } from './constraints'

export interface InvItem { it: FurnitureItem; box: LocalBox; height: number }
export interface TemplateInput {
  kind: RoomKind
  inv: InvItem[]
  /** focal point target name (fixed fireplace, a placed media console, or a window zone) */
  focal: string | null
  /** the kitchen's fixed island / run, if the room has one (open-plan zoning: lounge away from it, dining beside it) */
  kitchen?: string | null
  pendant?: string
  tableBox?: LocalBox
}

const edge: Constraint = { type: 'global', constraint: 'edge' }
const middle: Constraint = { type: 'global', constraint: 'middle' }
const corner: Constraint = { type: 'global', constraint: 'corner' }
const design = (constraint: Extract<Constraint, { type: 'design' }>['constraint'], weight?: number, depth?: number, required?: boolean): Constraint => ({ type: 'design', constraint, weight, depth, required })

/** ordered solver objects for one room */
export function roomTemplate(t: TemplateInput): SolverObject[] {
  const out: SolverObject[] = []
  const of = (type: string) => t.inv.filter((q) => q.it.type === type)
  const obj = (q: InvItem, constraints: Constraint[], extra: Partial<SolverObject> = {}): SolverObject => ({ name: q.it.id, type: q.it.type, box: q.box, height: q.height, constraints, ...extra })
  const used = new Set<string>()
  const push = (o: SolverObject) => { out.push(o); used.add(o.name) }
  const bed = of('bed')[0]
  const sofa = of('sofa')[0]
  const desk = of('desk')[0]
  const table = of('diningTable')[0] ?? of('diningSet')[0]

  // ---- sleeping group -----------------------------------------------------------------------------------
  if (bed) {
    const ns = of('nightstand')
    const nsW = ns.length ? Math.max(...ns.map((q) => q.box.maxX - q.box.minX)) : 0
    const bc: Constraint[] = [edge, design('solid-back', 2.5, undefined, bed.it.p?.lowProfile !== true), design('long-wall', 3.5), design('not-facing-door', 1.2, undefined, true), design('clear-around', 1.4, 0.7), design('clear-front', 1, 0.6), design('no-slivers', 0.6)]
    if (ns.length) bc.push(design('flank-room', ns.length > 1 ? 3 : 1.5, nsW))
    push(obj(bed, bc, { front: 0.05 }))
    of('nightstand').slice(0, 2).forEach((q, i) => push(obj(q, [edge, { type: 'relative', constraint: i % 2 ? 'right of' : 'left of', target: bed.it.id, gap: [0.02, 0.12], weight: 3, required: true }, { type: 'alignment', constraint: 'back aligned', target: bed.it.id, weight: 2, required: true }])))
    for (const q of of('dresser')) push(obj(q, [edge, { type: 'direction', constraint: 'face to', target: bed.it.id, weight: 0.8 }, { type: 'distance', constraint: 'far', target: bed.it.id, range: [0.9, 3.5], weight: 1.2 }, design('solid-back', 1.6), design('clear-front', 1.0, 0.8), design('away-from-doors', 0.6), design('no-slivers', 0.6)], { front: 0.6 }))
    // a bench at the foot only where it leaves a walkway past it
    for (const q of of('bench').slice(0, 1)) push(obj(q, [middle, { type: 'relative', constraint: 'in front of', target: bed.it.id, gap: [0.02, 0.12], weight: 3, required: true }, { type: 'alignment', constraint: 'center aligned', target: bed.it.id, weight: 2, required: true }, { type: 'direction', constraint: 'face same as', target: bed.it.id }], { front: 0.7 }))
  }
  // ---- seating group around a focal point ------------------------------------------------------------------
  if (sofa) {
    const focal = t.focal
    const sc: Constraint[] = [middle, design('away-from-doors', 0.8), design('no-slivers', 0.8), design('clear-front', 1.2, 1.1)]
    if (focal) sc.push({ type: 'direction', constraint: 'face to', target: focal, weight: 4, required: true }, { type: 'alignment', constraint: 'center aligned', target: focal, weight: 1.5 }, { type: 'distance', constraint: 'far', target: focal, range: [1.7, 3.2], weight: 2 })
    if (t.kitchen) sc.push({ type: 'distance', constraint: 'far', target: t.kitchen, range: [1.8, 12], weight: 2 })
    push(obj(sofa, sc))
    const ct = of('coffeeTable')[0]
    if (ct) push(obj(ct, [middle, { type: 'relative', constraint: 'in front of', target: sofa.it.id, gap: [0.45, 0.55], weight: 4, required: true }, { type: 'alignment', constraint: 'center aligned', target: sofa.it.id, weight: 2, required: true }, { type: 'direction', constraint: 'face same as', target: sofa.it.id }]))
    const hub = ct ? ct.it.id : sofa.it.id
    for (const q of [...of('model:lounge_chair'), ...of('armchair')].slice(0, 2)) {
      push(obj(q, [middle, { type: 'direction', constraint: 'face to', target: hub, weight: 4, required: true }, { type: 'distance', constraint: 'near', target: hub, range: [0.25, 0.75], weight: 1.5 }, { type: 'relative', constraint: 'flanking', target: sofa.it.id, weight: 2 }, design('away-from-doors', 0.8), design('no-slivers', 0.5)], { angled: true }))
    }
    for (const q of of('floorLamp').slice(0, 1)) push(obj(q, [middle, { type: 'relative', constraint: 'side of', target: sofa.it.id, gap: [0.03, 0.2], weight: 2 }, design('away-from-doors', 0.6)]))
  }
  // ---- media console as the focal point when there is no fireplace ----------------------------------------
  for (const q of of('mediaConsole')) if (!used.has(q.it.id)) out.unshift({ name: q.it.id, type: q.it.type, box: q.box, height: q.height, constraints: [edge, design('solid-back', 2), design('long-wall', 1), design('clear-front', 1.2, 2.0), design('away-from-doors', 0.6)], front: 0.6 }), used.add(q.it.id)
  // ---- dining ----------------------------------------------------------------------------------------------
  if (table && !used.has(table.it.id)) {
    const tc: Constraint[] = [middle, design('clear-around', 6, 0.9), design('away-from-doors', 1.2), design('no-slivers', 0.8)]
    if (t.kind === 'dining') tc.push(design('room-center', 3))
    if (t.pendant) tc.push({ type: 'alignment', constraint: 'same center', target: t.pendant, weight: t.kind === 'dining' ? 0.4 : 2 })
    if (t.kitchen) tc.push({ type: 'distance', constraint: 'near', target: t.kitchen, range: [0.9, 2.4], weight: 1.5 })
    push(obj(table, tc, { clearanceBox: t.tableBox }))
  }
  // ---- work ------------------------------------------------------------------------------------------------
  if (desk) {
    const dc: Constraint[] = [middle, design('face-room', 2.5), design('window-side', 2.5), design('clear-front', 1, 0.6), design('away-from-doors', 1), design('no-slivers', 0.8)]
    if (bed) dc.push({ type: 'distance', constraint: 'far', target: bed.it.id, range: [0.9, 4], weight: 2 })
    push(obj(desk, dc, { back: 0.55 }))
  }
  // ---- storage and accents ------------------------------------------------------------------------------------
  for (const q of of('dresser')) if (!used.has(q.it.id)) push(obj(q, [edge, design('solid-back', 1), design('clear-front', 1, 0.8), design('away-from-doors', 0.8), design('no-slivers', 0.6)], { front: 0.6 }))
  for (const q of of('shelving')) push(obj(q, [edge, design('solid-back', 1.5), design('clear-front', 1, 0.7), design('away-from-doors', 0.8), design('no-slivers', 0.6)], { front: 0.5 }))
  for (const q of [...of('armchair'), ...of('model:lounge_chair')]) if (!used.has(q.it.id)) {
    const c: Constraint[] = [corner, design('away-from-doors', 1), design('no-slivers', 0.6)]
    if (bed) c.push({ type: 'distance', constraint: 'far', target: bed.it.id, range: [0.6, 4] })
    push(obj(q, c))
  }
  for (const q of of('bench')) if (!used.has(q.it.id)) push(obj(q, [edge, design('away-from-doors', 1), design('no-slivers', 0.6)]))
  for (const q of of('floorLamp')) if (!used.has(q.it.id)) push(obj(q, [corner, design('away-from-doors', 1)]))
  for (const q of [...of('plantPot'), ...of('lowPlanter'), ...of('planterUrn')]) if (!used.has(q.it.id)) push(obj(q, [corner, design('away-from-doors', 1.2), design('no-slivers', 0.4)]))
  // anything else movable keeps to the walls
  for (const q of t.inv) if (!used.has(q.it.id) && q.it.type !== 'rug' && q.it.type !== 'diningChair') {
    const type = q.it.type
    const access = (t.kind === 'bath' || t.kind === 'kitchen') && FRONT_ACCESS.has(type)
    push(obj(q, [type === 'island' ? middle : edge, design('away-from-doors', 1), design('no-slivers', 0.6)],
      access ? { front: 0.5 } : {}))
  }
  for (const q of of('diningChair')) push(obj(q, [corner, design('away-from-doors', 1)]))
  return out
}
