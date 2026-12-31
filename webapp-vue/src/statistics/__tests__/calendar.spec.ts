import { describe, expect, it } from 'vitest'
import type { EditionResponse, PointsHistory, RosterMemberResponse } from '@/api/types'
import { calendarCells, headOf, spoken } from '../calendar'

const member = (userId: string, shortName: string): RosterMemberResponse => ({
  userId,
  shortName,
  fullName: shortName,
  bgColorHex: '#336699',
  points: { stable: 0 },
  streak: 0,
})
const members = [
  member('u-leela', 'Leel'),
  member('u-fry', 'Fry'),
  member('u-kif', 'Kif'),
  member('u-amy', 'Amy'),
]

const edition: EditionResponse = {
  id: 'e-1',
  label: null,
  targetAt: '2027-06-24T09:00:00Z',
  targetTimezone: 'Europe/Berlin',
  phaseTwoStartRound: -4,
  gamesFromRound: -9,
  gamesUntilRound: 0,
  frozen: true,
}

const history: PointsHistory = {
  rounds: [
    { number: -9, awardRule: 'ALL_QUALIFYING', game: 'Muster' },
    { number: -8, awardRule: 'ALL_QUALIFYING', game: 'Peilung' },
    // No game on -7.
    { number: -6, awardRule: 'ALL_QUALIFYING', game: 'Mische' },
    { number: -5, awardRule: 'CLOSEST_ONLY', game: 'Songblitz' },
    { number: -4, awardRule: 'CLOSEST_ONLY', game: 'Augenmaß' },
  ],
  points: { 'u-leela': [1, 1, 0, 2, 3], 'u-fry': [1, 0, 0, 0, 3], 'u-amy': [1, 0, 0, 0, 0] },
}

const cells = (over: Partial<Parameters<typeof calendarCells>[0]> = {}) =>
  calendarCells({ history, members, edition, currentRound: -3, ...over })
const cell = (round: number, over = {}) => cells(over).find((c) => c.round === round)!

describe('calendarCells', () => {
  it('spans the run from the game start to the target', () => {
    expect(cells().map((c) => c.kind)).toEqual([
      ...Array<string>(6).fill('finished'),
      'running',
      ...Array<string>(3).fill('ahead'),
      'target',
    ])
  })

  it('weighs a phase-one round by the share of players who scored', () => {
    expect(cell(-9)).toMatchObject({ share: 3 / 4, winners: [], stake: 0 })
    expect(cell(-6)).toMatchObject({ share: 0, scored: 0 })
  })

  it('gives a phase-two round its winners, in roster order, and the stake', () => {
    expect(cell(-4)).toMatchObject({ winners: members.slice(0, 2), stake: 3 })
  })

  it('keeps a round taken by someone who left', () => {
    const gone = { history: { ...history, points: { gone: [0, 0, 0, 2, 0] } } }
    expect(cell(-5, gone)).toMatchObject({ winners: [], share: 1, scored: 1 })
  })

  // The end of summer time lies in this run: the rounds go on at eleven o'clock local time.
  it('keeps the local start across a change of the clocks', () => {
    const autumn = { edition: { ...edition, targetAt: '2027-11-02T10:00:00Z' } }
    expect(cells(autumn).map((c) => c.start.toFormat('HH:mm'))).toEqual(Array(11).fill('11:00'))
    expect(cell(-2, autumn).start.day).toBe(30)
  })
})

describe('headOf', () => {
  it.each([
    ['a point each', -9, 'Runde −9: Muster', '14. Juni · 3 Punkte'],
    ['one point', -8, 'Runde −8: Peilung', '15. Juni · 1 Punkt'],
    ['no point', -6, 'Runde −6: Mische', '17. Juni · 0 Punkte'],
    ['no game', -7, 'Runde −7', '16. Juni · kein Spiel'],
    ['a winner', -5, 'Runde −5: Songblitz', '18. Juni · Leel +2'],
    ['a tie', -4, 'Runde −4: Augenmaß', 'Leel, Fry +3'],
    ['the running round', -3, 'Runde −3', 'läuft gerade'],
    ['a round to come', -1, 'Runde −1', '22. Juni'],
    ['the target', 1, 'Ziel', 'Donnerstag, 24. Juni, 11:00'],
  ])('names %s', (_name, round, title, detail) => {
    expect(headOf(cell(round))).toEqual([title, detail])
  })

  it('counts the winners where their names would not fit', () => {
    const three = {
      history: {
        ...history,
        points: { 'u-leela': [0, 0, 0, 2], 'u-fry': [0, 0, 0, 2], 'u-kif': [0, 0, 0, 2] },
      },
    }
    expect(headOf(cell(-5, three))[1]).toBe('3 Sieger +2')
  })
})

describe('spoken', () => {
  it.each([
    [-9, 'Runde −9, Mo., 14. Juni, Muster, 3 Punkte'],
    [-7, 'Runde −7, Mi., 16. Juni, kein Spiel'],
    [-3, 'Runde −3, So., 20. Juni, läuft gerade'],
    [-1, 'Runde −1, Di., 22. Juni'],
    [1, 'Ziel, Do., 24. Juni'],
  ])('tells all of round %i', (round, words) => {
    expect(spoken(cell(round))).toBe(words)
  })
})
