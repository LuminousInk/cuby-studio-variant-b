import type { HomeSpec, LevelSpec, V2 } from '../model/spec'

export const finitePoint = (p?: V2): p is V2 => !!p && p.every(Number.isFinite)

export function validWall(level: LevelSpec, wall: LevelSpec['walls'][number]) {
  const a = level.corners[wall.a], b = level.corners[wall.b]
  return finitePoint(a) && finitePoint(b) && Math.hypot(a[0] - b[0], a[1] - b[1]) > 0.001
    && (wall.thickness === undefined || (Number.isFinite(wall.thickness) && wall.thickness > 0.00001))
}

export function hasExportWalls(home: HomeSpec) {
  return home.levels.some((level) => level.walls.some((wall) => validWall(level, wall)))
}
