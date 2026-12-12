import { describe, expect, it } from 'vitest'
import { gameEntry } from '@/games/__tests__/gameFixtures'
import { levelOf, scoreRows } from '@/games/pushluck/scoreboard'

const run = (input: Parameters<typeof gameEntry>[0]) => gameEntry(input)

describe('scoreRows', () => {
  it('ranks a secured 7 above a burst 12 in phase two', () => {
    const rows = scoreRows({
      entries: [
        run({ userId: 'burst', outcome: { clicks: 12, burst: true }, points: 1 }),
        run({ userId: 'safe', outcome: { clicks: 7, burst: false }, points: 1 }),
      ],
      awardRule: null,
      mineUserId: null,
      stepPercent: 1,
    })

    expect(rows.map((row) => row.userId)).toEqual(['safe', 'burst'])
  })

  it('ranks points first, then clicks', () => {
    const rows = scoreRows({
      entries: [
        run({ userId: 'a', outcome: { clicks: 3, burst: false }, points: 1 }),
        run({ userId: 'b', outcome: { clicks: 9, burst: false }, points: 1 }),
        run({ userId: 'c', outcome: { clicks: 1, burst: false }, points: 4 }),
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
    expect(row!.burst).toBe(false)
    expect(row!.trail.map((dot) => dot.margin)).toEqual([50, -1])
  })

  it('does not put the viewer first', () => {
    const rows = scoreRows({
      entries: [
        run({ userId: 'x', outcome: { clicks: 9, burst: false }, points: 5 }),
        run({ userId: 'me', outcome: { clicks: 1, burst: false }, points: 1 }),
      ],
      awardRule: null,
      mineUserId: 'me',
      stepPercent: 1,
    })

    expect(rows.map((row) => row.userId)).toEqual(['x', 'me'])
  })
})

describe('levelOf', () => {
  it('a secured run cleared every click, a burst one all but the last', () => {
    expect(levelOf({ clicks: 7, burst: false })).toBe(7)
    expect(levelOf({ clicks: 26, burst: true })).toBe(25)
    expect(levelOf({ clicks: 1, burst: true })).toBe(0)
    expect(levelOf({ clicks: null, burst: false })).toBeNull()
  })
})
