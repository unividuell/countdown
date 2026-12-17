import { describe, expect, it } from 'vitest'
import type { GameRecords, RosterMemberResponse } from '@/api/types'
import { gameComponents } from '@/games/registry'
import { measures, recordRows } from '../records'

const member = (userId: string) => ({ userId, shortName: userId }) as RosterMemberResponse
const members = ['leela', 'fry', 'amy'].map(member)

const game = (over: Partial<GameRecords>): GameRecords => ({
  id: 'guess-hue',
  displayName: 'Farbgespür',
  higherIsBetter: false,
  records: {},
  ...over,
})

describe('measures', () => {
  it('knows every game', () => {
    expect(Object.keys(measures).sort()).toEqual(Object.keys(gameComponents).sort())
  })

  it.each([
    ['guess-hue', 2.906, '2,9°'],
    ['match-scale', 0.067, '6,7 %'],
    ['paint-ratio', 0.0097, '1,0'],
    ['echo-locate', 0.1265, '0,13'],
    ['deduster', 512.4, '512 ms'],
    ['song-snippet', 0.5, '0,5 s'],
    ['stack-floor', 49, '49'],
    ['turn-pipes', 44_621, '00:44'],
  ])('writes a record of %s', (id, value, label) => {
    expect(measures[id]!.format(value)).toBe(label)
  })
})

describe('recordRows', () => {
  it('ranks the lowest first, level players alike', () => {
    const [row] = recordRows([game({ records: { fry: 2, leela: 8, amy: 2 } })], members)
    expect(row!.entries.map((e) => [e.userId, e.rank, e.closeness])).toEqual([
      ['fry', 1, 1],
      ['amy', 1, 1],
      ['leela', 3, 0.25],
    ])
  })

  it('ranks the highest first where more is better', () => {
    const [row] = recordRows(
      [game({ id: 'stack-floor', higherIsBetter: true, records: { fry: 40, leela: 50 } })],
      members,
    )
    expect(row!.entries.map((e) => [e.userId, e.closeness])).toEqual([
      ['leela', 1],
      ['fry', 0.8],
    ])
  })

  // A perfect 0 leaves everybody else infinitely far off; nobody must land on NaN.
  it('survives a best of zero', () => {
    const low = recordRows([game({ records: { fry: 0, leela: 3 } })], members)
    expect(low[0]!.entries.map((e) => e.closeness)).toEqual([1, 0])
    const high = recordRows([game({ higherIsBetter: true, records: { fry: 0 } })], members)
    expect(high[0]!.entries[0]!.closeness).toBe(1)
  })

  it('goes by name, and leaves out a game no player on the roster has a record in', () => {
    const rows = recordRows(
      [
        game({ id: 'mix-color', displayName: 'Mische', records: { fry: 1 } }),
        game({ records: { 'has-left': 1 } }),
        game({ id: 'match-scale', displayName: 'Augenmaß', records: { fry: 1 } }),
      ],
      members,
    )
    expect(rows.map((r) => r.name)).toEqual(['Augenmaß', 'Mische'])
  })

  it('still shows a game it has no measure for', () => {
    const [row] = recordRows([game({ id: 'brand-new', records: { fry: 1.5 } })], members)
    expect(row!.entries[0]!.label).toBe('1,50')
  })
})
