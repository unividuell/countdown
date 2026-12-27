import { inField, type Point } from './field'

/** The server's limits for one tag (`TagDrawing`). */
export const MAX_STROKES = 200
export const MAX_POINTS = 4000

/** A point closer than this to the last one kept falls away — a finger reports more than it moves. */
const MIN_STEP = 20

/** How closely the way between two points is checked against the field's edge. */
const CHECK_STEP = 50

export interface Usage {
  points: number
  strokes: number
}

export interface Movement {
  /** What this movement has drawn: usually one stroke, one more each time it left the field. */
  readonly strokes: number[][]
  /** `full`: the budget is used up and the point is lost. */
  add(point: Point): 'kept' | 'skipped' | 'full'
}

/** One finger from touch to release. [used] is what the strokes before it take of the budget. */
export function startMovement(used: Usage): Movement {
  const strokes: number[][] = []
  let points = used.points
  /** The stroke still growing; `null` before the first point and after leaving the field. */
  let live: number[] | null = null

  return {
    strokes,
    add([exactX, exactY]) {
      const x = Math.round(exactX)
      const y = Math.round(exactY)
      if (!inField(x, y)) {
        live = null
        return 'skipped'
      }

      if (live) {
        const from: Point = [live.at(-2)!, live.at(-1)!]
        if (Math.hypot(x - from[0], y - from[1]) < MIN_STEP) return 'skipped'
        if (!staysInField(from, [x, y])) live = null
      }

      if (points >= MAX_POINTS) return 'full'
      if (!live) {
        if (used.strokes + strokes.length >= MAX_STROKES) return 'full'
        live = []
        strokes.push(live)
      }

      live.push(x, y)
      points += 1
      return 'kept'
    },
  }
}

/** The field curves in at the bore: a straight line between two points inside may still leave it. */
function staysInField(a: Point, b: Point): boolean {
  const steps = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / CHECK_STEP)
  for (let i = 1; i < steps; i++) {
    const t = i / steps
    if (!inField(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t)) return false
  }
  return true
}

export function usageOf(strokes: readonly number[][]): Usage {
  return {
    points: strokes.reduce((sum, stroke) => sum + stroke.length / 2, 0),
    strokes: strokes.length,
  }
}
