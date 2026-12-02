import { RECIPE_PACKAGE_IDS } from '../furniture/recipePackages'
import { readHotspots, readHotspotView } from './hotspots'
// ArchLang-compatible plan subset. Syntax and diagnostic categories follow
// ChanMeng666/archlang (MIT, 1756dc3). This parser is implemented for Cuby Studio.
import { DEFAULT_EXT_THICKNESS, DEFAULT_INT_THICKNESS } from './spec'
import type { FloorZone, HomeSpec, LevelSpec, OpeningSpec, PlanDimension, RoofSpec, RoomKind, RoomSpec, StairSpec, V2, WallSpec } from './spec'
import { insidePlan, planArea, planHome, PLAN_FINISHES, updatePlanGeometry } from './planHome'
export const ARCH_MAX_LENGTH = 180_000
const MAX_METRES = 500
const roomUses: Record<string, RoomKind> = {
  living: 'living', kitchen: 'kitchen', dining: 'dining', bedroom: 'bed', bed: 'bed', bath: 'bath', wc: 'bath',
  hall: 'hall', circulation: 'hall', storage: 'closet', closet: 'closet', garage: 'garage', office: 'office',
  laundry: 'laundry', utility: 'laundry', gym: 'gym', entry: 'entry',
}
const floors: Record<string, FloorZone> = {
  timber: 'wood', tile: 'tile', stone: 'stone', concrete: 'concrete', carpeting: 'carpet', deck: 'deck', paving: 'stone',
}
const canonicalUses: Partial<Record<RoomKind, string>> = { bed: 'bedroom', closet: 'storage', laundry: 'utility' }
const canonicalFloors: Partial<Record<FloorZone, string>> = { wood: 'timber', carpet: 'carpeting' }
const EPS = 0.00001

export interface ArchDiagnostic {
  severity: 'error' | 'warning'
  code: string
  line: number
  source: string
  message: string
}

type Token = { text: string; line: number; kind?: 'meta' | 'quoted' }
type Meta = Record<string, unknown>
type WallPath = { id: string; line: number; poly: V2[]; outside: boolean; thickness: number; height?: number; meta: Meta }
type RawRoom = { id: string; line: number; label: string; kind: RoomKind; poly: V2[]; floor?: FloorZone; meta: Meta }
type RawOpening = {
  id: string; line: number; kind: OpeningSpec['kind']; wall?: string; point?: V2; along?: number; percent?: boolean;
  fromEnd?: boolean; width: number; sill?: number; head?: number; swing?: OpeningSpec['swing']; into?: string;
  hinge?: OpeningSpec['hinge']; meta: Meta
}
type Storey = {
  line: number; number: number; name: string; height?: number; slab?: number; clear?: number; meta: Meta;
  paths: WallPath[]; rooms: RawRoom[]; openings: RawOpening[]; dimensions: PlanDimension[]; stairs: StairSpec[]; voids: { id: string; poly: V2[] }[]
}
const storey = (line: number, number = 1, name = 'Ground floor'): Storey =>
  ({ line, number, name, meta: {}, paths: [], rooms: [], openings: [], dimensions: [], stairs: [], voids: [] })

class ArchError extends Error {
  constructor(message: string, readonly line: number, readonly code = 'E_PARSE') { super(message) }
}

const distance = ([x, z]: V2, [a, b]: V2) => Math.hypot(x - a, z - b)
const pointAlong = (a: V2, b: V2, at: number, run: number): V2 =>
  [a[0] + (b[0] - a[0]) * at / run, a[1] + (b[1] - a[1]) * at / run]
const projection = (a: V2, b: V2, p: V2, run: number) => ((p[0] - a[0]) * (b[0] - a[0]) + (p[1] - a[1]) * (b[1] - a[1])) / run
const checkEnum = <T extends string>(value: unknown, options: readonly T[]) =>
  typeof value === 'string' && (options as readonly string[]).includes(value) ? value as T : undefined
const bounded = (value: unknown): number | undefined =>
  typeof value === 'number' && Number.isFinite(value) && Math.abs(value) <= MAX_METRES ? value : undefined
const metaId = (value: unknown, fallback: string) =>
  typeof value === 'string' && value.length > 0 && value.length <= 100 && !Object.hasOwn(Object.prototype, value) ? value : fallback

const record = (value: unknown): Meta => value && typeof value === 'object' && !Array.isArray(value) ? value as Meta : {}

function readRoof(value: unknown): RoofSpec | null {
  const meta = record(value)
  const id = metaId(meta.id, '')
  const kind = checkEnum(meta.kind, ['flat', 'shed', 'gable'])
  const dir = checkEnum(meta.dir, ['n', 's', 'e', 'w', 'ns', 'ew'])
  const x = bounded(meta.x), z = bounded(meta.z), w = bounded(meta.w), d = bounded(meta.d)
  const eave = bounded(meta.eave), ridge = bounded(meta.ridge)
  const overhang = record(meta.overhang)
  const n = bounded(overhang.n), s = bounded(overhang.s), e = bounded(overhang.e), west = bounded(overhang.w)
  if (!id || !kind || !dir || x === undefined || z === undefined || !w || w < 0 || !d || d < 0 ||
    eave === undefined || ridge === undefined || n === undefined || s === undefined || e === undefined || west === undefined) return null
  const roof: RoofSpec = { id, kind, dir, x, z, w, d, eave, ridge, overhang: { n, s, e, w: west } }
  for (const field of ['rot', 'ridgeAt', 'thickness', 'fascia', 'postSize'] as const) {
    const number = bounded(meta[field])
    if (number !== undefined) roof[field] = number
  }
  const soffit = checkEnum(meta.soffit, ['wood', 'dark', 'white'])
  const flatSurface = checkEnum(meta.flatSurface, ['membrane', 'gravel'])
  if (soffit) roof.soffit = soffit
  if (flatSurface) roof.flatSurface = flatSurface
  if (typeof meta.gutters === 'boolean') roof.gutters = meta.gutters
  if (Array.isArray(meta.posts)) roof.posts = meta.posts.flatMap((p): V2[] => {
    if (!Array.isArray(p) || p.length !== 2) return []
    const x = bounded(p[0]), z = bounded(p[1])
    return x === undefined || z === undefined ? [] : [[x, z]]
  })
  const solar = record(meta.solar)
  const rows = bounded(solar.rows), cols = bounded(solar.cols)
  if (rows && cols && Number.isInteger(rows) && Number.isInteger(cols) && rows > 0 && cols > 0 && rows <= 32 && cols <= 32) {
    const fromTop = bounded(solar.fromTop), shift = bounded(solar.shift)
    roof.solar = { rows, cols, ...(fromTop === undefined ? {} : { fromTop }), ...(shift === undefined ? {} : { shift }) }
  }
  return roof
}

class Reader {
  readonly diagnostics: ArchDiagnostic[] = []
  readonly lines: string[]
  private readonly tokens: Token[] = []
  private cursor = 0
  private serial = 0
  private constants = new Map<string, number>()
  private defaultHeight = 2.88

  constructor(source: string) {
    this.lines = source.split(/\r?\n/)
    if (source.length > ARCH_MAX_LENGTH) throw new ArchError('This plan is too long. Split it into smaller plans.', 1)
    const fenced = /^\s*```(?:arch|archlang)?\s*$/i
    for (const [i, line] of this.lines.entries()) {
      if (fenced.test(line)) continue
      const lex = /\s+|#.*|"(?:[^"\\]|\\.)*"|->|[{}(),=%:]|[-+]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?|x(?=[-+\d.(])|[A-Za-z_][\w.-]*/gy
      let index = 0
      while (index < line.length) {
        const text = lex.exec(line)?.[0]
        if (!text) throw new ArchError(`Unexpected character “${line[index]}”. Check the spelling and punctuation on this line.`, i + 1)
        index += text.length
        if (!text.trim()) continue
        if (text.startsWith('#')) {
          if (text.startsWith('# cuby ')) this.tokens.push({ text: text.slice(7), line: i + 1, kind: 'meta' })
          break
        }
        this.tokens.push({ text, line: i + 1, kind: text.startsWith('"') ? 'quoted' : undefined })
      }
    }
  }

  private get peek() { return this.tokens[this.cursor] ?? { text: 'end of plan', line: this.lines.length } }
  private is(word: string) { return !this.peek.kind && this.peek.text === word }
  private eat(word: string) { if (!this.is(word)) return false; this.cursor++; return true }
  private take() {
    if (this.cursor === this.tokens.length) this.fail('The plan ended early. Check for a missing closing brace or value.')
    return this.tokens[this.cursor++]
  }
  private require(word: string) { if (!this.eat(word)) this.fail(`Expected “${word}” here. Found “${this.peek.text}”.`) }
  private fail(message: string, line = this.peek.line, code?: string): never { throw new ArchError(message, line, code) }
  warn(line: number, code: string, message: string) {
    this.diagnostics.push({ severity: 'warning', code, line, source: this.lines[line - 1] ?? '', message })
  }
  private identifier() {
    const token = this.take()
    if (token.kind || !/^[A-Za-z_][\w.-]*$/.test(token.text)) this.fail('Use a name beginning with a letter for this ID.', token.line)
    return token.text
  }
  private id(prefix: string) {
    if (!this.eat('id')) return `${prefix}_${++this.serial}`
    this.require('=')
    return this.identifier()
  }
  private label() {
    const token = this.take()
    if (token.kind !== 'quoted') this.fail('Put this name in double quotes.', token.line)
    try {
      const value: string = JSON.parse(token.text)
      if (value.length > 160 || !value.trim()) this.fail('Use a name between 1 and 160 characters.', token.line)
      return value
    } catch (error) {
      if (error instanceof ArchError) throw error
      return this.fail('This quoted name contains an invalid escape.', token.line)
    }
  }
  private number() {
    const tok = this.take()
    const value = this.constants.get(tok.text) ?? (tok.kind ? NaN : Number(tok.text))
    if (!Number.isFinite(value) || Math.abs(value) > MAX_METRES * 1000) this.fail('Enter a number within ±500,000 mm, or use a defined constant.', tok.line)
    return value
  }
  private length() { return this.number() / 1000 }
  private positive(name: string, max = 100) {
    const line = this.peek.line, n = this.length()
    if (n <= 0 || n > max) this.fail(`${name} must be greater than zero and at most ${max * 1000} mm.`, line)
    return n
  }
  private point(): V2 {
    this.require('(')
    const x = this.length()
    this.require(',')
    const z = this.length()
    this.require(')')
    return [x, z]
  }
  private points() {
    const points = []
    while (this.is('(')) {
      if (points.length >= 128) this.fail('Use at most 128 points in one outline.')
      points.push(this.point())
    }
    return points
  }
  private rectangle(): V2[] {
    const [x, z] = this.point()
    this.require('size')
    const w = this.positive('Width', MAX_METRES)
    this.require('x')
    const d = this.positive('Depth', MAX_METRES)
    return [[x, z], [x + w, z], [x + w, z + d], [x, z + d]]
  }
  private shape() {
    if (this.eat('polygon')) return this.points()
    this.require('at')
    return this.rectangle()
  }
  private metadata(line: number): Meta {
    if (this.peek.kind !== 'meta' || this.peek.line !== line) return {}
    const token = this.take()
    try {
      const value: unknown = JSON.parse(token.text)
      if (value && typeof value === 'object' && !Array.isArray(value)) return value as Meta
    } catch { /* issue a source diagnostic below */ }
    return this.fail('The Cuby comment needs a JSON object.', token.line)
  }
  private isClause(clauses: string[]) { return clauses.some((clause) => this.is(clause)) }

  read(id: string) {
    this.require('plan')
    const name = this.label()
    this.require('{')
    const root = storey(this.peek.line)
    const levels: Storey[] = []
    let statementCount = 0
    while (!this.is('}')) {
      if (++statementCount > 1500) this.fail('Use at most 1,500 declarations per plan.')
      if (this.eat('level')) {
        const line = this.tokens[this.cursor - 1].line
        const n = this.number()
        if (!Number.isInteger(n) || n < 0 || levels.some((L) => L.number === n) || levels.length >= 12)
          this.fail('Give each level a different whole number, with at most 12 levels.', line)
        const L = storey(line, n, this.peek.kind === 'quoted' ? this.label() : `Level ${n}`)
        const scope = new Map(this.constants)
        while (this.isClause(['height', 'slab', 'clear'])) {
          const key = this.take().text as 'height' | 'slab' | 'clear'
          L[key] = this.positive(key, 20)
        }
        this.require('{')
        while (!this.is('}')) {
          if (++statementCount > 1500) this.fail('Use at most 1,500 declarations per plan.')
          this.statement(L, false)
        }
        L.meta = this.metadata(this.take().line)
        this.constants = scope
        levels.push(L)
      } else this.statement(root, true)
    }
    const meta = this.metadata(this.take().line)
    if (this.cursor !== this.tokens.length) this.fail('Remove the extra text after the closing brace.')
    if (levels.length && (root.paths.length || root.rooms.length || root.openings.length || root.dimensions.length || root.stairs.length || root.voids.length))
      this.fail('Put walls, rooms and openings inside their level blocks when using levels.', root.line, 'E_LEVEL_MIX')
    let elevation = 0.25
    const storeys = (levels.length ? levels : [root]).sort((a, b) => a.number - b.number)
    const resolved = storeys.map((L, i) => {
      const height = L.height ?? this.defaultHeight
      const floorThickness = L.slab ?? 0.23
      const ceiling = L.clear ?? height - (storeys[i + 1]?.slab ?? floorThickness)
      elevation = bounded(L.meta.elevation) ?? elevation
      if (ceiling <= 0 || ceiling > 20) this.fail('Clear ceiling height must be positive and at most 20 m. Check the storey height and slab.', L.line, 'E_LEVEL_HEIGHT')
      const level = this.resolve(L, elevation, ceiling)
      elevation += height
      return level
    })
    if (new Set(resolved.map((L) => L.id)).size !== resolved.length || resolved.some((L, i) => i > 0 && L.elevation <= resolved[i - 1].elevation))
      this.fail('Give each level a unique ID and a higher elevation than the level below.', root.line, 'E_LEVEL_HEIGHT')
    const originalOrder = storeys.map((L) => L.meta.order)
    if (originalOrder.every((order) => typeof order === 'number' && Number.isInteger(order) && order >= 0 && order < resolved.length) &&
      new Set(originalOrder).size === resolved.length) {
      const inOrder = Array.from(resolved)
      for (const [i, L] of inOrder.entries()) resolved[originalOrder[i] as number] = L
    }
    const finish = checkEnum(meta.interior, ['light-oak', 'walnut', 'ash', 'clay-oak', ...RECIPE_PACKAGE_IDS])
    const home = planHome(id, name, resolved, { ...PLAN_FINISHES, interior: finish ?? PLAN_FINISHES.interior })
    if (meta.interior !== undefined && !finish) this.warn(root.line, 'W_STYLE', 'Unknown interior palette. Light Oak & Limestone was applied.')
    if (Array.isArray(meta.roofs)) {
      const roofs = meta.roofs.map(readRoof)
      if (roofs.every((roof) => roof !== null) && new Set(roofs.map((roof) => roof.id)).size === roofs.length) home.roofs = roofs
      else this.warn(root.line, 'W_ROOF', 'Some roof footprints are invalid. Default roofs were applied.')
    }
    if (meta.hotspots !== undefined) {
      home.hotspots = readHotspots(meta.hotspots, resolved)
      if (!Array.isArray(meta.hotspots) || home.hotspots.length !== meta.hotspots.length)
        this.warn(root.line, 'W_HOTSPOT', 'Some hotspots have invalid fields and were skipped.')
      if (Array.isArray(meta.hotspotViews)) {
        for (const value of meta.hotspotViews) {
          const view = readHotspotView(value)
          if (view) home.views = [...home.views.filter(({ id }) => id !== view.id), view]
        }
      }
    }
    return home
  }

  private statement(L: Storey, root: boolean) {
    const token = this.take()
    const { text, line } = token
    if (token.kind) this.fail('Expected a plan declaration such as wall, room or door.', line)
    switch (text) {
      case 'units': this.require('mm'); break
      case 'grid': this.positive('Grid spacing'); break
      case 'north': this.require('up'); break
      case 'dims':
        this.require('auto')
        if (!this.isClause(['overall', 'all'])) this.fail('Use “dims auto overall” or “dims auto all”.')
        this.take()
        break
      case 'paper':
      case 'scale': {
        while (this.cursor < this.tokens.length && this.peek.line === line && !this.is('}')) this.take()
        break
      }
      case 'title': {
        this.require('{')
        while (!this.eat('}')) { this.identifier(); this.label() }
        break
      }
      case 'height':
        if (!root) this.fail('Put height in the level header, before its opening brace.', line, 'E_LEVEL_MIX')
        this.defaultHeight = this.positive('Storey height', 20)
        break
      case 'let': {
        const name = this.identifier()
        this.require('=')
        this.constants.set(name, this.number())
        break
      }
      case 'wall': L.paths.push(this.wall(line)); break
      case 'room': L.rooms.push(this.room(line)); break
      case 'door':
      case 'window':
      case 'opening': L.openings.push(this.opening(text, line)); break
      case 'dim': {
        const mode = this.eat('faces') || this.eat('clear')
        const a = this.point()
        this.require('->')
        const b = this.point()
        const offset = this.eat('offset') ? this.length() : 0.3
        const label = this.eat('text') ? this.label() : undefined
        if (distance(a, b) < EPS) this.fail('The two dimension points must be different.', line, 'E_DIM')
        if (mode) this.warn(line, 'W_DIM_MODE', 'This dimension uses its written endpoints in Cuby.')
        L.dimensions.push({ a, b, offset, ...(label ? { text: label } : {}) })
        break
      }
      case 'stair': {
        const id = this.id('stair')
        this.require('at')
        const [[x, z], , [u, v]] = this.rectangle()
        this.require('dir')
        const dir = this.take()
        if (!['up', 'down'].includes(dir.text) || dir.kind) this.fail('Write “dir up” or “dir down” for the stair.', dir.line)
        const alongZ = v - z >= u - x
        const width = this.eat('width') ? this.positive('Stair width', 10) : alongZ ? u - x : v - z
        const from: V2 = alongZ ? [(x + u) / 2, v] : [u, (z + v) / 2]
        const to: V2 = alongZ ? [from[0], z] : [x, from[1]]
        const meta = this.metadata(this.tokens[this.cursor - 1].line)
        const pair = (v: unknown, fallback: V2): V2 =>
          Array.isArray(v) && v.length === 2 && v.every((n) => bounded(n) !== undefined) ? [v[0], v[1]] : fallback
        const rail = checkEnum(meta.rail, ['left', 'right', 'both', 'none'])
        if (dir.text === 'up') L.stairs.push({ id: metaId(meta.id, id), from: pair(meta.from, from), to: pair(meta.to, to), width, ...(rail ? { rail } : {}) })
        break
      }
      case 'void': {
        const id = this.id('void')
        const poly = this.shape()
        this.polygon(poly, line)
        L.voids.push({ id, poly })
        break
      }
      default:
        this.fail(`“${text}” is outside Cuby’s ArchLang subset. Use explicit walls, rooms, openings and levels from the prompt.`, line, 'E_UNSUPPORTED')
    }
  }

  private wall(line: number): WallPath {
    const id = this.id('wall')
    const cat = this.take()
    if (cat.kind || !['exterior', 'partition', 'interior', 'structural'].includes(cat.text))
      this.fail('Choose “exterior” for an outside wall or “partition” for an inside wall.', cat.line)
    this.require('thickness')
    const thickness = this.positive('Wall thickness', 3)
    const height = this.eat('height') ? this.positive('Wall height', 20) : undefined
    this.require('{')
    const poly = this.points()
    if (this.eat('close') && poly.length) poly.push(poly[0])
    if (poly.length < 2 || poly.some((p, i) => i > 0 && distance(p, poly[i - 1]) < 0.01))
      this.fail('A wall needs at least two points, with each segment at least 10 mm long.', line, 'E_WALL')
    this.require('}')
    return { id, line, poly, outside: cat.text === 'exterior', thickness, height, meta: this.metadata(this.tokens[this.cursor - 1].line) }
  }

  private polygon(poly: V2[], line: number) {
    if (poly.length < 3 || poly.some((p, i) => poly.slice(0, i).some((q) => distance(p, q) < EPS)) || planArea(poly) < 0.01)
      this.fail('Draw a closed outline with at least three different corners and a measurable area.', line, 'E_ROOM_POLYGON')
    const side = (a: V2, b: V2, p: V2) => (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0])
    for (const [i, a] of poly.entries()) for (let j = i + 2; j < poly.length; j++) {
      const b = poly[i + 1], c = poly[j], d = poly[(j + 1) % poly.length]
      if (!b || (i === 0 && j === poly.length - 1)) continue
      if (side(a, b, c) * side(a, b, d) < -EPS && side(c, d, a) * side(c, d, b) < -EPS)
        this.fail('Two edges cross in this outline. Put the corners in order around the perimeter.', line, 'E_ROOM_POLYGON')
    }
  }

  private room(line: number): RawRoom {
    const id = this.id('room')
    const poly = this.shape()
    this.polygon(poly, line)
    const room: RawRoom = { id, line, poly, label: id, kind: 'living', meta: {} }
    while (this.isClause(['label', 'uses', 'floor'])) {
      const clause = this.take().text
      if (clause === 'label') {
        room.label = this.label()
        if (this.eat('at')) this.point()
      } else {
        const key = this.identifier()
        if (clause === 'uses' && Object.hasOwn(roomUses, key)) room.kind = roomUses[key]
        else if (clause === 'floor' && Object.hasOwn(floors, key)) room.floor = floors[key]
        else this.warn(line, 'W_ROOM_USE', `Cuby did not recognize the room’s ${clause === 'uses' ? 'use' : 'floor finish'} “${key}”. The default was applied.`)
      }
    }
    room.meta = this.metadata(this.tokens[this.cursor - 1].line)
    return room
  }

  private opening(text: 'door' | 'window' | 'opening', line: number): RawOpening {
    const id = this.id(text)
    let kind: OpeningSpec['kind'] = text
    if (text === 'door' && this.isClause(['hinged', 'sliding', 'glazed_sliding', 'garage', 'barn', 'bifold', 'pocket', 'double'])) {
      const variant = this.take().text
      if (variant === 'sliding' || variant === 'glazed_sliding') kind = 'slider'
      else if (variant === 'garage') kind = 'garage'
      else if (variant !== 'hinged') this.warn(line, 'W_DOOR_KIND', `“${variant}” uses a regular hinged door in Cuby.`)
    }
    if (text === 'window' && this.isClause(['fixed', 'casement', 'sliding', 'tilt', 'tilt_turn'])) this.take()
    const o: RawOpening = { id, line, kind, width: 0, meta: {} }
    if (this.eat('on')) {
      o.wall = this.identifier()
      if (!this.eat('at') || this.eat('center')) { o.along = 0.5; o.percent = true }
      else {
        const at = this.number()
        o.percent = this.eat('%')
        o.along = o.percent ? at / 100 : at / 1000
        if (this.eat('from')) {
          o.fromEnd = this.eat('end')
          if (!o.fromEnd) this.require('start')
        }
      }
    } else {
      this.require('at')
      o.point = this.point()
    }
    while (this.isClause(['width', 'sill', 'head', 'wall', 'swing', 'hinge'])) {
      const clause = this.take().text
      switch (clause) {
        case 'width': o.width = this.positive('Opening width', 30); break
        case 'sill': o.sill = this.length(); break
        case 'head': o.head = this.positive('Opening head height', 20); break
        case 'wall': o.wall = this.identifier(); break
        case 'swing':
          if (this.eat('into')) o.into = this.identifier()
          else if (this.eat('in') || this.eat('inward')) o.swing = 'in'
          else if (this.eat('out') || this.eat('outward')) o.swing = 'out'
          else this.fail('Use “swing in”, “swing out” or “swing into” followed by a room ID.')
          break
        case 'hinge':
          if (this.eat('near')) {
            o.hinge = this.eat('end') ? 'end' : 'start'
            if (o.hinge === 'start') this.require('start')
          } else if (this.eat('left')) o.hinge = 'start'
          else if (this.eat('right')) o.hinge = 'end'
          else this.fail('Use “hinge near start” or “hinge near end”.')
          break
      }
    }
    if (!o.width) this.fail('Give this opening a width in millimetres, such as “width 900”.', line, 'E_OPENING_WIDTH')
    o.meta = this.metadata(this.tokens[this.cursor - 1].line)
    return o
  }

  private resolve(L: Storey, elevation: number, ceiling: number): LevelSpec {
    const corners: Record<string, V2> = {}
    const coordinateKeys = new Map<string, string>()
    const corner = (p: V2) => {
      const key = p.join(',')
      let id = coordinateKeys.get(key)
      if (id === undefined) {
        id = `p${coordinateKeys.size + 1}`
        coordinateKeys.set(key, id)
        corners[id] = p
      }
      return id
    }
    const roomAt = (p: V2) => L.rooms.find((r) => insidePlan(p, r.poly))
    const used = new Set<string>()
    const unique = (id: string, line: number) => {
      if (used.has(id)) this.fail(`The ID “${id}” is already used on this level. Give this item its own ID.`, line, 'E_DUP_ID')
      used.add(id)
    }
    const rooms = L.rooms.map((r): RoomSpec => {
      unique(r.id, r.line)
      const { floorVisible, accent, autoFromWalls } = r.meta
      const ceil = checkEnum(r.meta.ceiling, ['flat', 'vault', 'open'])
      const ceilingHeight = bounded(r.meta.ceilingHeight)
      if (planArea(r.poly) < 2 && r.kind !== 'closet') this.warn(r.line, 'W_ROOM_TOO_SMALL', `${r.label} is under 2 m². Check that there is room to move.`)
      return {
        id: metaId(r.meta.id, r.id), name: r.label, kind: r.kind, poly: r.poly.map(corner),
        ...(r.floor ? { floor: r.floor } : {}),
        ...(typeof floorVisible === 'boolean' ? { floorVisible } : {}),
        ...(autoFromWalls === true ? { autoFromWalls } : {}),
        ...(ceil ? { ceiling: ceil } : {}),
        ...(ceilingHeight !== undefined && ceilingHeight > 0 && ceilingHeight <= 20 ? { ceilingHeight } : {}),
        ...(r.meta.ceilingFinish === 'wood' ? { ceilingFinish: 'wood' } : {}),
        ...(typeof accent === 'string' && /^#[\da-f]{6}$/i.test(accent) ? { accent } : {}),
      }
    })
    for (const hole of L.voids) {
      const exact = rooms.find((r) => r.poly.length === hole.poly.length && hole.poly.every((p) => r.poly.includes(corner(p))))
      if (exact) exact.floorVisible = false
      else rooms.push({ id: hole.id, name: 'Open to below', kind: 'hall', poly: hole.poly.map(corner), floorVisible: false })
    }
    const walls: WallSpec[] = []
    const byPath = new Map<string, { wall: WallSpec; a: V2; b: V2; run: number }[]>()
    for (const path of L.paths) {
      unique(path.id, path.line)
      const { poly, thickness, meta } = path
      const closed = poly[0] === poly.at(-1)
      const winding = poly.reduce((sum, [x, z], i) => i ? sum + poly[i - 1][0] * z - x * poly[i - 1][1] : sum, 0)
      const segments = poly.slice(1).map((b, i) => {
        if (walls.length >= 1500) this.fail('Use at most 1,500 wall segments per level.', path.line, 'E_WALL')
        const a = poly[i], run = distance(a, b)
        const center = pointAlong(a, b, run / 2, run)
        const left: V2 = [(b[1] - a[1]) / run, -(b[0] - a[0]) / run]
        const side = (sign: number) => !!roomAt([center[0] + sign * left[0] * 0.03, center[1] + sign * left[1] * 0.03])
        const outside = path.outside ? checkEnum(meta.outside, ['left', 'right']) ??
          (side(1) !== side(-1) ? side(1) ? 'right' : 'left' : closed && winding < 0 ? 'right' : 'left') : undefined
        const cladding = checkEnum(meta.cladding, ['siding', 'metal', 'stucco', 'stone', 'panel', 'board', 'batten', 'concrete'])
        const claddingFrom = bounded(meta.claddingFrom), topEnd = bounded(meta.topEnd)
        const top = bounded(meta.top) ?? (path.height === undefined ? undefined : elevation + path.height)
        const wall: WallSpec = {
          id: poly.length === 2 ? metaId(meta.id, path.id) : `${path.id}-${i + 1}`, a: corner(a), b: corner(b),
          ...(meta.implicitThickness === true ? {} : { thickness }),
          ...(outside ? { outside } : {}), ...(cladding ? { cladding } : {}),
          ...(claddingFrom === undefined ? {} : { claddingFrom }),
          ...(top === undefined ? {} : { top }), ...(topEnd === undefined ? {} : { topEnd }),
          ...(typeof meta.low === 'boolean' ? { low: meta.low } : {}),
          ...(meta.autoOutside === true ? { autoOutside: true } : {}),
          ...(meta.emptyOpenings === true ? { openings: [] } : {}),
        }
        walls.push(wall)
        return { wall, a, b, run }
      })
      byPath.set(path.id, segments)
    }
    for (const o of L.openings) {
      unique(o.id, o.line)
      const candidates = o.wall ? byPath.get(o.wall) : undefined
      let segment: NonNullable<typeof candidates>[number] | undefined
      let at = 0
      if (o.point) {
        const point = o.point
        const matches = (o.wall ? candidates || [] : [...byPath.values()].flat()).flatMap((s) => {
          const t = projection(s.a, s.b, point, s.run)
          const off = distance(point, pointAlong(s.a, s.b, t, s.run))
          return t >= -EPS && t <= s.run + EPS && off < 0.2 ? [{ s, t, off }] : []
        }).sort((a, b) => a.off - b.off)
        if (matches.length > 1 && matches[1].off - matches[0].off < EPS)
          this.fail(`“${o.id}” is on more than one wall. Give it a wall ID and a distance from the start.`, o.line, 'E_OPENING_HOST_AMBIGUOUS')
        segment = matches[0]?.s
        at = matches[0]?.t ?? 0
      } else if (candidates) {
        const total = candidates.reduce((sum, s) => sum + s.run, 0)
        at = (o.along ?? 0) * (o.percent ? total : 1)
        if (o.fromEnd) at = total - at
        segment = candidates.find((s, i) => {
          if (at <= s.run + EPS || i === candidates.length - 1) return true
          at -= s.run
          return false
        })
      }
      if (!segment) this.fail(`“${o.id}” needs a wall${o.wall ? ` named “${o.wall}”` : ' near that point'}. Check its host wall.`, o.line, 'E_OPENING_HOST')
      const { wall, a, b, run } = segment
      if (at - o.width / 2 < -EPS || at + o.width / 2 > run + EPS) {
        const message = `“${o.id}” extends past the end of its wall. Move it toward the centre or reduce its width.`
        if (o.meta.authored === true && at >= 0 && at <= run) this.warn(o.line, 'W_OPENING_OUTSIDE', message)
        else this.fail(message, o.line, 'E_OPENING_OUTSIDE')
      } else if (Math.min(at, run - at) - o.width / 2 < 0.08)
        this.warn(o.line, 'W_DOOR_NEAR_CORNER', `“${o.id}” leaves less than 80 mm at the end of its wall.`)
      const head = o.head ?? Math.min(o.kind === 'opening' ? ceiling : 2.1, ceiling)
      const sill = o.sill ?? bounded(o.meta.sill) ?? (o.kind === 'window' ? 0.9 : 0)
      if (sill < 0 || head <= sill) this.fail('The opening head must be higher than its sill, and the sill must be above or at floor level.', o.line, 'E_OPENING_HEIGHT')
      if (head > (wall.top ?? elevation + ceiling) - elevation + EPS)
        this.warn(o.line, 'W_OPENING_HEIGHT', `“${o.id}” is taller than its wall or ceiling. Check its head height.`)
      if (wall.openings?.some((p) => Math.abs(p.at - at) + EPS < (p.width + o.width) / 2 && p.sill < head && p.head > sill)) {
        const message = `“${o.id}” overlaps another opening on this wall. Move it or reduce its width.`
        if (o.meta.authored === true) this.warn(o.line, 'W_OPENING_OVERLAP', message)
        else this.fail(message, o.line, 'E_OPENING_OVERLAP')
      }
      let swing = o.swing
      if (o.into) {
        const center = pointAlong(a, b, at, run)
        const dx = (b[1] - a[1]) / run, dz = -(b[0] - a[0]) / run
        const left = roomAt([center[0] + dx * 0.20, center[1] + dz * 0.20])
        const right = roomAt([center[0] - dx * 0.20, center[1] - dz * 0.20])
        if (left?.id !== o.into && right?.id !== o.into) this.fail(`The opening does not touch “${o.into}”. Check the room ID and the opening location.`, o.line, 'E_OPENING_ROOM')
        const insideIsLeft = wall.outside ? wall.outside === 'right' : !!left
        swing = (left?.id === o.into) === insideIsLeft ? 'in' : 'out'
      }
      const kind = o.meta.kind === 'pivot' && o.kind === 'door' ? 'pivot' : o.kind
      const frame = checkEnum(o.meta.frame, ['black', 'bronze', 'white', 'wood'])
      const panes = bounded(o.meta.panes), transom = bounded(o.meta.transom)
      const opening: OpeningSpec = {
        id: metaId(o.meta.id, o.id), kind, at, width: o.width, sill, head,
        ...(swing ? { swing } : {}), ...(o.hinge ? { hinge: o.hinge } : {}),
        ...(frame ? { frame } : {}), ...(panes && Number.isInteger(panes) && panes <= 64 && panes > 0 ? { panes } : {}),
        ...(transom === undefined ? {} : { transom }),
        ...(o.meta.garagePanels === 'door' ? { garagePanels: 'door' } : {}),
      }
      for (const key of ['interior', 'canopy', 'glazed'] as const) {
        const value = o.meta[key]
        if (typeof value === 'boolean') opening[key] = value
      }
      ;(wall.openings ??= []).push(opening)
    }
    if (L.number === 1 && walls.some((w) => w.outside) && !walls.some((w) => w.outside && w.openings?.some((o) => o.kind !== 'window')))
      this.warn(L.paths.find((p) => p.outside)?.line ?? L.line, 'W_NO_ENTRANCE', 'No exterior entrance is marked on this floor. Add a door, slider or open passage to an outside wall.')
    for (const list of [walls, rooms]) if (new Set(list.map((x) => x.id)).size !== list.length)
      this.fail('Two original Cuby IDs resolve to the same name. Give each object its own ID.', L.line, 'E_DUP_ID')
    const segments = [...byPath.values()].flat()
    const openTo = (r: RawRoom, glazed: boolean) => segments.some(({ wall, a, b, run }) =>
      (!glazed || wall.outside) && wall.openings?.some((o) => {
        if (glazed ? o.kind !== 'window' && o.kind !== 'slider' && !o.glazed : o.kind === 'window' || o.sill > 0.1) return false
        const p = pointAlong(a, b, o.at, run)
        const off = (wall.thickness ?? 0.32) / 2 + 0.075
        const nx = (b[1] - a[1]) / run * off, nz = (a[0] - b[0]) / run * off
        return insidePlan([p[0] + nx, p[1] + nz], r.poly) || insidePlan([p[0] - nx, p[1] - nz], r.poly)
      }))
    const onWall = (p: V2) => segments.some(({ wall, a, b, run }) => {
      const t = projection(a, b, p, run)
      return t >= -0.02 && t <= run + 0.02 && distance(p, pointAlong(a, b, t, run)) < (wall.thickness ?? 0.12) / 2 + 0.05
    })
    for (const r of L.rooms) {
      if (r.meta.floorVisible === false) continue
      const enclosed = r.poly.every((a, i) => {
        const b = r.poly[(i + 1) % r.poly.length]
        return [0.15, 0.5, 0.85].every((t) => onWall(pointAlong(a, b, t, 1)))
      })
      if (enclosed && !openTo(r, false) && !L.stairs.length && (L.number <= 1 || r.kind !== 'hall'))
        this.warn(r.line, 'W_ROOM_DISCONNECTED', `${r.label} is enclosed without a walk-through opening. Add a door or open passage.`)
      if (r.kind === 'bed' && !openTo(r, true))
        this.warn(r.line, 'W_ROOM_NO_DAYLIGHT', `${r.label} has no exterior glazing. Add a window or glazed slider for daylight.`)
    }
    const columns = Array.isArray(L.meta.columns) ? L.meta.columns.flatMap((entry): NonNullable<LevelSpec['columns']> => {
      const { at, size } = record(entry)
      if (!Array.isArray(at) || at.length !== 2) return []
      const x = bounded(at[0]), z = bounded(at[1]), width = bounded(size)
      return x === undefined || z === undefined || width === undefined || width <= 0 ? [] : [{ at: [x, z], size: width }]
    }) : undefined
    const level: LevelSpec = {
      id: metaId(L.meta.id, L.number === 1 ? 'ground' : `level-${L.number}`), name: L.name, elevation, ceiling, corners, walls, rooms,
      ...(L.slab === undefined ? {} : { floorThickness: L.slab }),
      ...(L.meta.autoRooms === true ? { autoRooms: true } : {}),
      ...(typeof L.meta.preserveWallThickness === 'boolean' ? { preserveWallThickness: L.meta.preserveWallThickness } : {}),
      ...(columns?.length ? { columns } : {}),
      ...(L.stairs.length ? { stairs: L.stairs } : {}), ...(L.dimensions.length ? { dimensions: L.dimensions } : {}),
    }
    return level
  }
}

export function archToHome(source: string, id = 'text-plan'): { home: HomeSpec | null; diagnostics: ArchDiagnostic[] } {
  let reader: Reader | undefined
  try {
    reader = new Reader(source)
    const home = reader.read(id)
    return { home, diagnostics: reader.diagnostics }
  } catch (error) {
    if (!(error instanceof ArchError)) throw error
    return { home: null, diagnostics: [{
      severity: 'error', line: error.line, code: error.code, message: error.message,
      source: (reader?.lines ?? source.slice(0, ARCH_MAX_LENGTH).split(/\r?\n/))[error.line - 1] ?? '',
    }, ...(reader?.diagnostics ?? [])] }
  }
}

const mm = (m: number) => String(Number((m * 1000).toPrecision(14)))
const pt = ([x, z]: V2) => `(${mm(x)},${mm(z)})`
const comment = (meta: Meta) => {
  const json = JSON.stringify(meta)
  return json === '{}' ? '' : ` # cuby ${json}`
}
const idFor = (id: string, prefix: string, i: number, seen: Set<string>) => {
  let wire = /^[A-Za-z_][\w.-]*$/.test(id) && !seen.has(id) ? id : `${prefix}_${i + 1}`
  while (seen.has(wire)) wire += '_'
  seen.add(wire)
  return wire
}

export function homeToArch(spec: HomeSpec) {
  const lines = [`plan ${JSON.stringify(spec.name)} {`, '  units mm', '  north up', '  dims auto all']
  const levels = [...spec.levels].sort((a, b) => a.elevation - b.elevation)
  const reordered = levels.some((L, i) => L !== spec.levels[i])
  for (const [i, L] of levels.entries()) {
    const next = levels[i + 1]
    const height = next ? next.elevation - L.elevation : L.ceiling + (L.floorThickness ?? 0.23)
    lines.push(`  level ${i + 1} ${JSON.stringify(L.name)} height ${mm(height)}${L.floorThickness === undefined ? '' : ` slab ${mm(L.floorThickness)}`} clear ${mm(L.ceiling)} {`)
    const seen = new Set<string>()
    for (const [j, w] of L.walls.entries()) {
      const wire = idFor(w.id, 'wall', j, seen)
      const thickness = w.thickness ?? (w.outside ? DEFAULT_EXT_THICKNESS : DEFAULT_INT_THICKNESS)
      const { outside, cladding, top, topEnd, claddingFrom, low, autoOutside } = w
      lines.push(`    wall id=${wire} ${outside ? 'exterior' : 'partition'} thickness ${mm(thickness)} { ${pt(L.corners[w.a])} ${pt(L.corners[w.b])} }` +
        comment({ id: wire !== w.id ? w.id : undefined, outside, cladding, top, topEnd, claddingFrom, low, autoOutside,
          implicitThickness: w.thickness === undefined || undefined, emptyOpenings: w.openings?.length === 0 || undefined }))
      for (const [k, o] of (w.openings ?? []).entries()) {
        const oid = idFor(o.id, 'opening', k, seen)
        const type = o.kind === 'slider' ? 'door' : o.kind === 'garage' || o.kind === 'pivot' ? 'door' : o.kind
        const variant = o.kind === 'slider' ? ' glazed_sliding' : o.kind === 'garage' ? ' garage' : ''
        const swing = o.swing ? ` swing ${o.swing}` : ''
        const hinge = o.hinge ? ` hinge near ${o.hinge}` : ''
        const sill = type === 'window' ? ` sill ${mm(o.sill)}` : ''
        const { panes, transom, frame, interior, canopy, glazed, garagePanels } = o
        lines.push(`    ${type} id=${oid}${variant} on ${wire} at ${mm(o.at)} width ${mm(o.width)}${sill} head ${mm(o.head)}${swing}${hinge}` +
          comment({ authored: true, id: oid !== o.id ? o.id : undefined, kind: o.kind === 'pivot' ? o.kind : undefined,
            sill: type !== 'window' && o.sill ? o.sill : undefined, panes, transom, frame, interior, canopy, glazed, garagePanels }))
      }
    }
    for (const [j, r] of L.rooms.entries()) {
      const wire = idFor(r.id, 'room', j, seen)
      const { floorVisible, ceiling, ceilingHeight, ceilingFinish, accent, autoFromWalls } = r
      lines.push(`    room id=${wire} polygon ${r.poly.map((c) => pt(L.corners[c])).join(' ')} label ${JSON.stringify(r.name)} uses ${canonicalUses[r.kind] ?? r.kind}${r.floor ? ` floor ${canonicalFloors[r.floor] ?? r.floor}` : ''}` +
        comment({ id: wire !== r.id ? r.id : undefined, floorVisible, ceiling, ceilingHeight, ceilingFinish, accent, autoFromWalls }))
    }
    for (const [j, s] of (L.stairs ?? []).entries()) {
      const wire = idFor(s.id, 'stair', j, seen)
      const alongZ = Math.abs(s.to[1] - s.from[1]) >= Math.abs(s.to[0] - s.from[0])
      const a: V2 = alongZ ? [s.from[0] - s.width / 2, Math.min(s.from[1], s.to[1])] : [Math.min(s.from[0], s.to[0]), s.from[1] - s.width / 2]
      const run = distance(s.from, s.to)
      lines.push(`    stair id=${wire} at ${pt(a)} size ${mm(alongZ ? s.width : run)}x${mm(alongZ ? run : s.width)} dir up width ${mm(s.width)}` +
        comment({ id: wire !== s.id ? s.id : undefined, from: s.from, to: s.to, rail: s.rail }))
    }
    for (const d of L.dimensions ?? []) lines.push(`    dim ${pt(d.a)}->${pt(d.b)} offset ${mm(d.offset)}${d.text ? ` text ${JSON.stringify(d.text)}` : ''}`)
    lines.push('  }' + comment({ id: L.id, elevation: L.elevation, order: reordered ? spec.levels.indexOf(L) : undefined,
      preserveWallThickness: L.preserveWallThickness, autoRooms: L.autoRooms, columns: L.columns }))
  }
  const hotspotViews = spec.views.filter(({ id }) => spec.hotspots?.some(({ view }) => view === id))
  lines.push('}' + comment({ interior: spec.finishes.interior, roofs: spec.roofs,
    hotspots: spec.hotspots, hotspotViews: hotspotViews.length ? hotspotViews : undefined }), '')
  const losses = ['Corner IDs are regenerated from coordinates. Unused corners are omitted.',
    'Roof detailing, site and exterior finishes use Cuby defaults. Camera views linked from hotspots are preserved. Furniture, lights, platforms and presentation settings are omitted.']
  return { arch: lines.join('\n'), losses }
}

export function prepareImportedPlan(imported: HomeSpec, target: HomeSpec): HomeSpec {
  // Retain the lot the user is working on while making the text plan a fresh draft.
  const formatted = updatePlanGeometry({ ...imported, id: target.id, site: {
    ...imported.site,
    ...(target.site.boundary ? { boundary: target.site.boundary, slope: target.site.slope } : {}),
  } }, false)
  const authored = imported.views.filter(({ id }) => imported.hotspots?.some(({ view }) => view === id))
  return authored.length ? { ...formatted, views: [...formatted.views.filter(({ id }) => !authored.some((view) => view.id === id)), ...authored] } : formatted
}
