import { describe, expect, it } from 'vitest'
import { gameEntry } from '@/games/__tests__/gameFixtures'
import { levelOf, scoreRows } from '@/games/pushluck/scoreboard'

const run = (input: Parameters<typeof gameEntry>[0]) => gameEntry(input)

describe('scoreRows', () => {
  it('ranks a secured 7 above a blown 12 in phase two', () => {
    const rows = scoreRows({
      entries: [
        run({ userId: 'blown', outcome: { clicks: 12, blown: true }, points: 1 }),
        run({ userId: 'safe', outcome: { clicks: 7, blown: false }, points: 1 }),
      ],
      awardRule: null,
      mineUserId: null,
      stepPercent: 1,
    })

    expect(rows.map((row) => row.userId)).toEqual(['safe', 'blown'])
  })

  it('ranks points first, then clicks', () => {
    const rows = scoreRows({
      entries: [
        run({ userId: 'a', outcome: { clicks: 3, blown: false }, points: 1 }),
        run({ userId: 'b', outcome: { clicks: 9, blown: false }, points: 1 }),
        run({ userId: 'c', outcome: { clicks: 1, blown: false }, points: 4 }),
      ],
      awardRule: null,
      mineUserId: null,
      stepPercent: 1,
    })

    expect(rows.map((row) => row.userId)).toEqual(['c', 'b', 'a'])
  })

  it('keeps the trail of an entry without an outcome', () => {
    const [row] = scoreRows({
      entries: [run({ outcome: null, steps: [{ roll: 50 }, { junk: true }, { roll: 0 }] })],
      awardRule: null,
      mineUserId: null,
      stepPercent: 1,
    })

    expect(row!.clicks).toBeNull()
    expect(row!.blown).toBe(false)
    expect(row!.trail.map((dot) => dot.margin)).toEqual([50, -1])
  })

  it('does not put the viewer first', () => {
    const rows = scoreRows({
      entries: [
        run({ userId: 'x', outcome: { clicks: 9, blown: false }, points: 5 }),
        run({ userId: 'me', outcome: { clicks: 1, blown: false }, points: 1 }),
      ],
      awardRule: null,
      mineUserId: 'me',
      stepPercent: 1,
    })

    expect(rows.map((row) => row.userId)).toEqual(['x', 'me'])
  })
})

describe('levelOf', () => {
  it('a secured run keeps its clicks, a blown one nothing', () => {
    expect(levelOf({ clicks: 7, blown: false })).toBe(7)
    expect(levelOf({ clicks: 26, blown: true })).toBeNull()
    expect(levelOf({ clicks: null, blown: false })).toBeNull()
  })
})
