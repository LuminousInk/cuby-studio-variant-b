// Constraint vocabulary of the floor-object layout solver.
//
// Ported from Holodeck (allenai/Holodeck, ai2holodeck/generation/floor_objects.py, Apache-2.0,
// https://github.com/allenai/Holodeck): its LLM writes one line per object, e.g.
//   "sofa | edge | face to, tv stand | center aligned, tv stand"
// and the DFS solver turns those into hard filters (global edge) and soft scores (everything else).
// Here the templates in ./templates.ts write the same constraints directly from interior-design rules, and the
// vocabulary gains a few design terms (solid back wall, focal distance, clearance) that Holodeck's LLM could
// only hint at through object order.

/** Holodeck "global": edge = back against a wall (hard), middle = free standing, corner = edge + touching a second wall */
export interface GlobalConstraint { type: 'global'; constraint: 'edge' | 'middle' | 'corner' }
/**
 * Holodeck "relative": position in the target's local frame (its front is local +z).
 * `gap` (ours) = wanted clear distance between the two footprints, [min, max] metres. `flanking` (ours): in front of
 * the target but beside its sight line (lounge chairs at the ends of a sofa group, never between sofa and focal point).
 */
export interface RelativeConstraint {
  type: 'relative'
  constraint: 'in front of' | 'behind' | 'left of' | 'right of' | 'side of' | 'flanking'
  target: string
  gap?: [number, number]
}
/** Holodeck "direction": face to = the facing ray hits the target; same / opposite = parallel orientations */
export interface DirectionConstraint { type: 'direction'; constraint: 'face to' | 'face same as' | 'face opposite to'; target: string }
/** Holodeck "alignment": centres on one line (in the target's frame: same local x); `back aligned` (ours): backs flush */
export interface AlignmentConstraint { type: 'alignment'; constraint: 'center aligned' | 'back aligned' | 'same center'; target: string }
/** Holodeck "distance": near scores 1 → 0 over 0..0.8 m, far rises with distance; `range` (ours) = ideal [min, max] */
export interface DistanceConstraint { type: 'distance'; constraint: 'near' | 'far'; target: string; range?: [number, number] }
/**
 * Design rules (ours), scored per placement:
 *  - solid-back: the back is on a stretch of wall without windows or doors (headboards, sofas, shelving)
 *  - long-wall: prefer the longest solid stretch of wall, centred on it
 *  - not-facing-door: the facing ray avoids the interior door
 *  - face-room: faces the centre of the room
 *  - room-center: prefers the centre of the room
 *  - window-side: a window to the side (desk perpendicular to the window wall)
 *  - clear-front: `depth` metres of open floor in front (pull-out space for chairs, drawers)
 *  - clear-around: `depth` metres of open floor all round (dining table)
 *  - away-from-doors: keep out of the approach to the room's doors
 *  - no-slivers: neighbours either touch or leave a walkable gap
 *  - flank-room: a nightstand (`depth` = its width) fits flush on each side against the same wall (beds)
 */
export interface DesignConstraint {
  type: 'design'
  constraint: 'solid-back' | 'long-wall' | 'not-facing-door' | 'face-room' | 'room-center' | 'window-side' | 'clear-front' | 'clear-around' | 'away-from-doors' | 'no-slivers' | 'flank-room'
  depth?: number
}

export type Constraint = (GlobalConstraint | RelativeConstraint | DirectionConstraint | AlignmentConstraint | DistanceConstraint | DesignConstraint) & {
  /** overrides the type weight below */
  weight?: number
  /** a hard constraint (ours): poses satisfying it less than halfway are discarded, so the object is dropped rather than
   *  parked somewhere meaningless (a nightstand that cannot stand beside the bed) */
  required?: boolean
}

/** Holodeck's constraint_type2weight, plus ours */
export const TYPE_WEIGHT: Record<Constraint['type'], number> = {
  global: 1.0,
  relative: 0.5,
  direction: 0.5,
  alignment: 0.5,
  distance: 1.8,
  design: 1.0,
}

export interface LocalBox { minX: number; maxX: number; minZ: number; maxZ: number }

/** one object for the solver: an item of the room's inventory with its real local bounds */
export interface SolverObject {
  /** item id; constraints of later objects name it as their target */
  name: string
  type: string
  box: LocalBox
  /** top above the floor (tall items may not stand against windows) */
  height: number
  constraints: Constraint[]
  /** rugs: only collide with other soft objects, ignore door clearances */
  soft?: boolean
  /** try rotations facing each 'face to' target besides the four axis rotations (lounge chairs angled in) */
  angled?: boolean
  /** extra pull-out depth kept free in front of the object (FRONT_ACCESS items) */
  front?: number
  /** the approach is behind the integrated desk chair */
  back?: number
  /** table top bounds when the footprint includes integrated chairs */
  clearanceBox?: LocalBox
  preferred?: { x: number; z: number; rot?: number }
}
