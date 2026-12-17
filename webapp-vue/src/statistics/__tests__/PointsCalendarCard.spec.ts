import { describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { ref } from 'vue'
import type { EditionResponse, PointsHistory, RosterMemberResponse } from '@/api/types'
import PointsCalendarCard from '../PointsCalendarCard.vue'

// happy-dom has no layout; give the grid the box it has on a phone.
vi.mock('@vueuse/core', () => ({ useElementSize: () => ({ width: ref(343), height: ref(260) }) }))

const member = (userId: string, shortName: string, bgColorHex: string): RosterMemberResponse => ({
  userId,
  shortName,
  fullName: shortName,
  bgColorHex,
  points: { stable: 0 },
  streak: 0,
})
const members = [
  member('u-leela', 'Leel', '#7b4fa3'),
  member('u-fry', 'Fry', '#e4572e'),
  member('u-kif', 'Kif', '#7fb069'),
  member('u-amy', 'Amy', '#f48fb1'),
]

// The target is a Thursday, so round -9 starts on Monday, 14 June.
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

const make = (
  props: Partial<{ history: PointsHistory; currentRound: number; edition: EditionResponse }> = {},
) => mount(PointsCalendarCard, { props: { history, members, edition, currentRound: -3, ...props } })
type Card = ReturnType<typeof make>

const cell = (w: Card, round: number) => w.get(`[data-round="${round}"]`)
const kinds = (w: Card) => w.findAll('[role="gridcell"]').map((c) => c.attributes('data-kind'))
const head = (w: Card) => w.get('[data-test="points-calendar-head"]').text()
const foot = (w: Card) => w.get('[data-test="points-calendar-foot"]').text()
const tap = (w: Card, round: number) => cell(w, round).trigger('click')
const share = (w: Card, round: number) =>
  cell(w, round).find<HTMLElement>('[data-test="points-calendar-share"]')
const winners = (w: Card, round: number) =>
  cell(w, round)
    .findAll('[data-test="points-calendar-winner"]')
    .map((s) => s.attributes('style'))

describe('PointsCalendarCard', () => {
  it('spans the whole run, from the game start to the target', () => {
    expect(kinds(make())).toEqual([
      ...Array<string>(6).fill('finished'),
      'running',
      'ahead',
      'ahead',
      'ahead',
      'target',
    ])
  })

  it('puts a round on the weekday it starts, a week per column', () => {
    const w = make()
    expect(cell(w, -9).attributes('style')).toContain('grid-area: 2 / 2') // Monday, first week
    expect(cell(w, -3).attributes('style')).toContain('grid-area: 8 / 2') // Sunday
    expect(cell(w, 1).attributes('style')).toContain('grid-area: 5 / 3') // Thursday
    expect(cell(w, -9).text()).toBe('14')
  })

  it('says how far the run is and where it leads', () => {
    const w = make()
    expect(head(w)).toContain('Punktekalender')
    expect(head(w)).toContain('6 von 10 Runden')
    expect(foot(w)).toContain('noch 4 Runden')
    expect(foot(w)).toContain('Do., 24. Juni 2027')
  })

  it('counts nothing down after the target', () => {
    const w = make({ currentRound: 5 })
    expect(head(w)).toContain('10 von 10 Runden')
    expect(foot(w)).not.toContain('noch')
    expect(kinds(w).filter((k) => k !== 'finished')).toEqual(['target'])
  })

  it('fills a phase-one round by the share of players who scored', () => {
    const w = make()
    // 3 of 4 and 1 of 4, on top of the .2 every point shows.
    expect(Number(share(w, -9).element.style.opacity)).toBeCloseTo(0.8)
    expect(Number(share(w, -8).element.style.opacity)).toBeCloseTo(0.4)
    expect(share(w, -6).exists()).toBe(false)
  })

  it('colours a phase-two round by whoever took it, shared when tied', () => {
    const w = make()
    expect(winners(w, -5)).toEqual([expect.stringContaining('#7b4fa3')])
    expect(winners(w, -4)).toEqual([
      expect.stringContaining('#7b4fa3'),
      expect.stringContaining('#e4572e'),
    ])
  })

  it('lets the finished rounds come in as they were played', () => {
    const w = make()
    const at = (round: number) =>
      Number(cell(w, round).get('[data-enter]').attributes('data-enter'))
    expect(at(-9)).toBe(0)
    expect(at(-8)).toBeCloseTo(1 / 5)
    expect(at(-5)).toBeCloseTo(4 / 5)
    expect(at(-4)).toBe(1)
  })

  it('still fills a round taken by someone who left', () => {
    const w = make({ history: { ...history, points: { gone: [0, 0, 0, 2, 0] } } })
    expect(winners(w, -5)).toEqual([])
    expect(share(w, -5).element.style.opacity).toBe('1')
  })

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
  ])('names %s', async (_name, round, title, detail) => {
    const w = make()
    await tap(w, round)
    const [left, right] = w.get('[data-test="points-calendar-head"]').element.children
    expect(left!.textContent).toBe(title)
    expect(right!.textContent).toBe(detail)
  })

  it('starts with nothing selected and lets go on a second tap', async () => {
    const w = make()
    expect(w.find('[aria-selected="true"]').exists()).toBe(false)
    await tap(w, -9)
    expect(cell(w, -9).attributes('aria-selected')).toBe('true')
    await tap(w, -9)
    expect(w.find('[aria-selected="true"]').exists()).toBe(false)
  })

  it('is one tab stop, starting on the running round', async () => {
    const w = make()
    const stops = () => w.findAll('[tabindex="0"]').map((c) => c.attributes('data-round'))
    expect(stops()).toEqual(['-3'])

    await w.get('[role="grid"]').trigger('keydown', { key: 'ArrowUp' })
    expect(stops()).toEqual(['-4'])
    await w.get('[role="grid"]').trigger('keydown', { key: 'ArrowLeft' }) // before the run
    expect(stops()).toEqual(['-4'])
    await w.get('[role="grid"]').trigger('keydown', { key: 'ArrowRight' }) // after the target
    expect(stops()).toEqual(['-4'])
  })

  it('shows the run before any round is finished', () => {
    const w = make({ history: { rounds: [], points: {} }, currentRound: -9 })
    expect(kinds(w)[0]).toBe('running')
    expect(head(w)).toContain('0 von 10 Runden')
  })

  // The threshold may still be in the edition (an admin's is): the card must not draw from it.
  it('looks the same with and without a phase two to come', () => {
    const phaseOne = {
      rounds: history.rounds.slice(0, 3),
      points: { 'u-fry': [1, 0, 0] },
    }
    const html = (phaseTwoStartRound: number | null) =>
      make({
        history: phaseOne,
        currentRound: -5,
        edition: { ...edition, phaseTwoStartRound },
      }).html()
    expect(html(-4)).toBe(html(null))
  })
})
