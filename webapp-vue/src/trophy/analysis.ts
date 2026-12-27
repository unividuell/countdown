/**
 * What a tag's strokes mean for the printed stencil, where every stroke is a slot:
 *
 *    ╭─────╮        an island, closed in by a slot, would fall out: two webs hold it
 *    │ ╭─╮ ┊web
 *    │ ╰─╯ │        a wall thinner than NARROW would break: marked
 *    ╰─────╯
 *
 * Computed on a grid of its own, from the strokes alone. Never read back from a canvas: that is
 * anti-aliased and differs between devices.
 */
import { NARROW, PEN, WEB, type Point } from './field'

export interface Analysis {
  /** Centre lines of the webs, as `x1, y1, x2, y2`. */
  webs: number[][]
  /** Centres of the cells ([CELL] wide) of walls that are too thin. */
  narrow: Point[]
}

/** Edge of a grid cell, 1/100 mm. */
export const CELL = 10

/** The grid: the field and a little more than a web's length around it. */
const LEFT = -2000
const BOTTOM = -1700
const COLS = 400
const ROWS = 290
const SIZE = COLS * ROWS

/** An island smaller than this (2 mm², in cells) may fall out. */
const MIN_ISLAND = 20_000 / CELL ** 2
const RAYS = 48
/**
 * How far a web reaches into the island and into the wall. Less into the wall: at the edge of the
 * field it must stay within what the server accepts (`TagDrawing`), grid steps included.
 */
const HOLD = { island: 30, wall: 15 }
/** A thin tongue up to this long (cells) is the tip of a sharp corner. */
const TIP = 150 / CELL

type Mask = Uint8Array

const cellAt = (x: number, y: number): number => {
  const col = Math.floor((x - LEFT) / CELL)
  const row = Math.floor((y - BOTTOM) / CELL)
  return col < 0 || row < 0 || col >= COLS || row >= ROWS ? -1 : row * COLS + col
}
const centreX = (cell: number): number => LEFT + ((cell % COLS) + 0.5) * CELL
const centreY = (cell: number): number => BOTTOM + (Math.floor(cell / COLS) + 0.5) * CELL

export function analyse(strokes: readonly number[][]): Analysis {
  if (strokes.length === 0) return { webs: [], narrow: [] }

  const slot: Mask = new Uint8Array(SIZE)
  for (const s of strokes) {
    for (let i = 0; i < Math.max(2, s.length - 2); i += 2) {
      stampLine(slot, 1, s[i]!, s[i + 1]!, s[i + 2] ?? s[i]!, s[i + 3] ?? s[i + 1]!, PEN)
    }
  }

  const islands = findIslands(slot)
  const webs = placeWebs(slot, islands)

  // The stencil's material: everything beside the slots, plus the webs, without what falls out.
  for (const [x1, y1, x2, y2] of webs) stampLine(slot, 0, x1!, y1!, x2!, y2!, WEB)
  for (const island of islands) {
    if (island.length < MIN_ISLAND) for (const cell of island) slot[cell] = 1
  }

  return { webs, narrow: findNarrow(slot) }
}

/** Sets every cell within half a [width] of the line to [value]. */
function stampLine(
  mask: Mask,
  value: 0 | 1,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  width: number,
): void {
  const reach = width / 2
  const dx = x2 - x1
  const dy = y2 - y1
  const squared = dx * dx + dy * dy

  const colFrom = Math.max(0, Math.floor((Math.min(x1, x2) - reach - LEFT) / CELL))
  const colTo = Math.min(COLS - 1, Math.floor((Math.max(x1, x2) + reach - LEFT) / CELL))
  const rowFrom = Math.max(0, Math.floor((Math.min(y1, y2) - reach - BOTTOM) / CELL))
  const rowTo = Math.min(ROWS - 1, Math.floor((Math.max(y1, y2) + reach - BOTTOM) / CELL))

  for (let row = rowFrom; row <= rowTo; row++) {
    for (let col = colFrom; col <= colTo; col++) {
      const cell = row * COLS + col
      const px = centreX(cell) - x1
      const py = centreY(cell) - y1
      const t = squared === 0 ? 0 : Math.max(0, Math.min(1, (px * dx + py * dy) / squared))
      if ((px - t * dx) ** 2 + (py - t * dy) ** 2 <= reach * reach) mask[cell] = value
    }
  }
}

const STRAIGHT = [1, -1, COLS, -COLS]
const AROUND = [...STRAIGHT, COLS + 1, COLS - 1, -COLS + 1, -COLS - 1]

/** The neighbours of [cell] inside the grid, without wrapping round its sides. */
function neighbours(cell: number, offsets: readonly number[]): number[] {
  const col = cell % COLS
  return offsets
    .map((offset) => cell + offset)
    .filter((next) => next >= 0 && next < SIZE && Math.abs((next % COLS) - col) <= 1)
}

/** All cells reachable from [start] over cells that [open] admits; marks them in [seen]. */
function flood(
  start: number,
  seen: Mask,
  offsets: readonly number[],
  open: (cell: number) => boolean,
): number[] {
  const reached = [start]
  seen[start] = 1
  // `reached` grows while it is walked.
  for (const cell of reached) {
    for (const next of neighbours(cell, offsets)) {
      if (seen[next] || !open(next)) continue
      seen[next] = 1
      reached.push(next)
    }
  }
  return reached
}

function components(offsets: readonly number[], open: (cell: number) => boolean, seen: Mask) {
  const found: number[][] = []
  for (let cell = 0; cell < SIZE; cell++) {
    if (!seen[cell] && open(cell)) found.push(flood(cell, seen, offsets, open))
  }
  return found
}

/** Pieces of wall the slots cut off from the rest of the stencil. */
function findIslands(slot: Mask): number[][] {
  const seen: Mask = new Uint8Array(SIZE)
  const isWall = (cell: number) => slot[cell] === 0
  // Strokes keep off the grid's edge, so its corner belongs to the stencil itself.
  flood(0, seen, STRAIGHT, isWall)
  return components(STRAIGHT, isWall, seen)
}

function placeWebs(slot: Mask, islands: number[][]): number[][] {
  const webs: number[][] = []

  /** Wall that is held already: 1. */
  const held: Mask = new Uint8Array(SIZE)
  for (let cell = 0; cell < SIZE; cell++) held[cell] = slot[cell] ? 0 : 1
  for (const island of islands) for (const cell of island) held[cell] = 0

  // Round by round: a ring within a ring can only hold on to the outer one, once that is held.
  let waiting = islands.filter((island) => island.length >= MIN_ISLAND)
  while (waiting.length > 0) {
    const placed = waiting.map((island) => ({ island, webs: websOf(island, slot, held) }))
    const now = placed.filter((p) => p.webs.length > 0)
    if (now.length === 0) break

    for (const { island, webs: found } of now) {
      webs.push(...found)
      for (const cell of island) held[cell] = 1
    }
    waiting = placed.filter((p) => p.webs.length === 0).map((p) => p.island)
  }

  return webs
}

/**
 * The shortest way across the slot to held wall, and the shortest one on another side. Looked for on
 * rays from the island's centroid, which need not lie in it (a crescent, a ring).
 */
function websOf(island: number[], slot: Mask, held: Mask): number[][] {
  const x = island.reduce((sum, cell) => sum + centreX(cell), 0) / island.length
  const y = island.reduce((sum, cell) => sum + centreY(cell), 0) / island.length
  const own: Mask = new Uint8Array(SIZE)
  for (const cell of island) own[cell] = 1

  const ways: { angle: number; length: number; web: number[] }[] = []
  for (let i = 0; i < RAYS; i++) {
    const angle = (i / RAYS) * 2 * Math.PI
    const cos = Math.cos(angle)
    const sin = Math.sin(angle)

    /** Where the ray last left the island into the slot. */
    let from: number | null = null
    let previous = -1
    for (let r = 0; ; r += CELL / 2) {
      const cell = cellAt(x + r * cos, y + r * sin)
      if (cell === -1) break

      if (slot[cell]) {
        if (previous !== -1 && own[previous]) from = r
      } else {
        if (from !== null && held[cell]) {
          const web = [from - HOLD.island, r + HOLD.wall].flatMap((at) => [
            x + at * cos,
            y + at * sin,
          ])
          ways.push({ angle, length: r - from, web: web.map(Math.round) })
        }
        from = null
      }
      previous = cell
    }
  }

  const [first, ...rest] = ways.sort((a, b) => a.length - b.length)
  if (!first) return []
  const second = rest.find((way) => Math.cos(way.angle - first.angle) < -0.5)
  return second ? [first.web, second.web] : [first.web]
}

/**
 * Walls in which a disc of NARROW does not fit (a morphological opening), without sharp corners:
 *
 *    neck ▓██▓        held on two sides, or a long thin tongue: marked
 *    tip  ▓◣          held on one side and short: every sharp corner has one
 */
function findNarrow(slot: Mask): Point[] {
  // A touch smaller: a wall of just NARROW, ragged by the grid, still counts as wide enough.
  const near = discOffsets(NARROW / 2 / CELL - 0.1)
  const touchesWall = (cell: number) => neighbours(cell, STRAIGHT).some((next) => !slot[next])

  // Where the disc's middle can not go: close to a slot. Its edge is enough to look from.
  const blocked = slot.slice()
  for (let cell = 0; cell < SIZE; cell++) {
    if (slot[cell] && touchesWall(cell)) spread(cell, near, blocked, 1)
  }

  // What the disc covers from everywhere else.
  const wide: Mask = new Uint8Array(SIZE)
  const cover = discOffsets(NARROW / 2 / CELL + 1)
  for (let cell = 0; cell < SIZE; cell++) {
    if (blocked[cell]) continue
    if (neighbours(cell, STRAIGHT).some((next) => blocked[next])) spread(cell, cover, wide, 1)
    else wide[cell] = 1
  }

  const isNarrow = (cell: number) => !slot[cell] && !wide[cell]
  return components(AROUND, isNarrow, new Uint8Array(SIZE))
    .filter((spot) => breaks(spot, (cell) => !slot[cell] && wide[cell] === 1))
    .flat()
    .map((cell): Point => [centreX(cell), centreY(cell)])
}

function breaks(spot: number[], isWide: (cell: number) => boolean): boolean {
  const joints = spot.filter((cell) => neighbours(cell, AROUND).some(isWide))
  if (joints.length === 0) return true

  const inJoints = new Set(joints)
  const seen: Mask = new Uint8Array(SIZE)
  flood(joints[0]!, seen, AROUND, (cell) => inJoints.has(cell))
  if (joints.some((cell) => !seen[cell])) return true

  return spot.some((cell) =>
    joints.every(
      (joint) =>
        Math.hypot(centreX(cell) - centreX(joint), centreY(cell) - centreY(joint)) > TIP * CELL,
    ),
  )
}

function discOffsets(radius: number): [col: number, row: number][] {
  const reach = Math.ceil(radius)
  const offsets: [number, number][] = []
  for (let row = -reach; row <= reach; row++) {
    for (let col = -reach; col <= reach; col++) {
      if (col * col + row * row <= radius * radius) offsets.push([col, row])
    }
  }
  return offsets
}

function spread(cell: number, offsets: [number, number][], mask: Mask, value: 0 | 1): void {
  const col = cell % COLS
  const row = Math.floor(cell / COLS)
  for (const [dc, dr] of offsets) {
    const c = col + dc
    const r = row + dr
    if (c >= 0 && r >= 0 && c < COLS && r < ROWS) mask[r * COLS + c] = value
  }
}
