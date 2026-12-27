import { describe, expect, it } from 'vitest'
import type { Point } from '@/trophy/field'
import { MAX_POINTS, MAX_STROKES, startMovement, usageOf } from '@/trophy/strokes'

const UNUSED = { points: 0, strokes: 0 }

function strokesOf(...points: Point[]): number[][] {
  const movement = startMovement(UNUSED)
  points.forEach((p) => movement.add(p))
  return movement.strokes
}

describe('startMovement', () => {
  it('makes a dot of a single touch', () => {
    expect(strokesOf([100, 50])).toEqual([[100, 50]])
  })

  it('draws nothing outside the field', () => {
    expect(strokesOf([0, 2000], [300, 2000])).toEqual([])
  })

  it('stores whole units', () => {
    expect(strokesOf([0.4, 0.6])).toEqual([[0, 1]])
  })

  it('skips a point the finger has barely moved to', () => {
    const movement = startMovement(UNUSED)
    movement.add([0, 0])

    expect(movement.add([10, 0])).toBe('skipped')
    expect(movement.add([20, 0])).toBe('kept')
    expect(movement.strokes).toEqual([[0, 0, 20, 0]])
  })

  it('starts a new stroke after leaving the field, without a line across', () => {
    expect(strokesOf([0, 0], [0, 2000], [300, 0])).toEqual([
      [0, 0],
      [300, 0],
    ])
  })

  it('starts a new stroke when a fast swipe jumps across the bore', () => {
    expect(strokesOf([-1150, -1020], [1150, -1020])).toEqual([
      [-1150, -1020],
      [1150, -1020],
    ])
  })

  it('stops at the budget of points', () => {
    const movement = startMovement({ points: MAX_POINTS - 1, strokes: 1 })

    expect(movement.add([0, 0])).toBe('kept')
    expect(movement.add([100, 0])).toBe('full')
    expect(movement.strokes).toEqual([[0, 0]])
  })

  it('stops at the budget of strokes', () => {
    const movement = startMovement({ points: 0, strokes: MAX_STROKES - 1 })

    expect(movement.add([0, 0])).toBe('kept')
    movement.add([0, 2000])
    expect(movement.add([300, 0])).toBe('full')
    expect(movement.strokes).toEqual([[0, 0]])
  })
})

describe('usageOf', () => {
  it('counts strokes and their points', () => {
    expect(
      usageOf([
        [0, 0, 100, 0],
        [5, 5],
      ]),
    ).toEqual({ points: 3, strokes: 2 })
  })
})
