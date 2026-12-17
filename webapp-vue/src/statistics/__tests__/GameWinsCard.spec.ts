import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import type { PointsHistory, RosterMemberResponse } from '@/api/types'
import GameWinsCard from '../GameWinsCard.vue'

const member = (userId: string, shortName: string): RosterMemberResponse => ({
  userId,
  shortName,
  fullName: `${shortName} Voll`,
  bgColorHex: '#336699',
  points: { stable: 0 },
  streak: 0,
})

// Roster order, deliberately not by name.
const members = [member('u-leela', 'Leel'), member('u-fry', 'Fry')]

// Game, its rounds, then how many of them Leela and Fry won; deliberately not by name.
const PLAYED: [game: string, rounds: number, leela: number, fry: number][] = [
  ['Songblitz', 6, 3, 5],
  ['Augenmaß', 2, 2, 0],
  ['Mische', 4, 0, 1],
]
const runs = (wins: number, rounds: number) =>
  Array.from({ length: rounds }, (_, i) => Number(i < wins))
const history: PointsHistory = {
  rounds: PLAYED.flatMap(([game, rounds]) =>
    Array.from({ length: rounds }, () => ({ game, awardRule: 'ALL_QUALIFYING' as const })),
  ).map((r, i) => ({ ...r, number: i - 12 })),
  points: {
    'u-leela': PLAYED.flatMap(([, rounds, leela]) => runs(leela, rounds)),
    'u-fry': PLAYED.flatMap(([, rounds, , fry]) => runs(fry, rounds)),
  },
}

const make = (h = history, m = members) =>
  mount(GameWinsCard, { props: { history: h, members: m }, attachTo: document.body })
type Card = ReturnType<typeof make>

const cell = (w: Card, name: string) => w.get(`[role="gridcell"][aria-label^="${name}"]`)
const head = (w: Card) => w.get('[data-test="statistic-head"]').text()

describe('GameWinsCard', () => {
  it('lists the games by name', () => {
    const rows = make().findAll('[role="rowheader"]')
    expect(rows.map((r) => r.text())).toEqual(['Augenmaß', 'Mische', 'Songblitz'])
  })

  it('keeps the players in roster order', async () => {
    const w = make()
    const names = () => w.findAll('[data-test="game-wins-player"]').map((p) => p.text())
    expect(names()).toEqual(['Leel', 'Fry'])

    await w.setProps({ members: [...members].reverse() })
    expect(names()).toEqual(['Fry', 'Leel'])
  })

  it('shades a cell by the share of that game’s rounds, not by the count', () => {
    const w = make()
    const opacity = (name: string) =>
      Number((cell(w, name).get('span').element as HTMLElement).style.opacity)

    // 2 of 2 outshines 5 of 6; 1 of 4 stays visible; no win stays empty.
    expect(opacity('Leel, Augenmaß')).toBe(1)
    expect(opacity('Fry, Songblitz')).toBeLessThan(1)
    expect(opacity('Fry, Mische')).toBeGreaterThan(0.25)
    expect(opacity('Fry, Augenmaß')).toBe(0)
  })

  it('lets all cells come in at once', () => {
    const marks = make().findAll('[data-enter]')
    expect(marks).toHaveLength(PLAYED.length * members.length)
    expect(new Set(marks.map((m) => m.attributes('data-enter')))).toEqual(new Set(['0']))
  })

  it('starts with nothing selected, headed by what it counts', () => {
    const w = make()
    expect(w.find('[aria-selected="true"]').exists()).toBe(false)
    expect(head(w)).toContain('Gewonnene Runden')
    expect(head(w)).toContain('12 Runden')
  })

  it('deselects on a second tap', async () => {
    const w = make()
    await cell(w, 'Fry, Songblitz').trigger('click')
    await cell(w, 'Fry, Songblitz').trigger('click')
    expect(w.find('[aria-selected="true"]').exists()).toBe(false)
    expect(head(w)).toContain('Gewonnene Runden')

    // The same cell again: selected once more.
    await cell(w, 'Fry, Songblitz').trigger('click')
    expect(head(w)).toContain('Fry · Songblitz')
  })

  it('selects a tapped cell', async () => {
    const w = make()
    await cell(w, 'Fry, Songblitz').trigger('click')
    expect(head(w)).toContain('Fry · Songblitz')
    expect(head(w)).toContain('5 von 6 gewonnen')
    expect(w.findAll('[aria-selected="true"]')).toHaveLength(1)
  })

  it('marks the selected row and column without changing their size', async () => {
    const w = make()
    await cell(w, 'Leel, Augenmaß').trigger('click')
    const labels = w.findAll('[role="rowheader"], [data-test="game-wins-player"]')
    const marked = labels.filter((l) => l.classes().includes('text-chart-mark-selected'))
    expect(marked.map((l) => l.text())).toEqual(['Leel', 'Augenmaß'])
    // The labels size the grid's tracks: bold is wider, and every cell would jump.
    for (const l of labels) expect(l.classes()).not.toContain('font-bold')
  })

  it('walks the grid by arrow keys, one tab stop in all', async () => {
    const w = make()
    expect(w.findAll('[role="gridcell"][tabindex="0"]')).toHaveLength(1)

    await cell(w, 'Leel, Augenmaß').trigger('keydown', { key: 'ArrowRight' })
    expect(head(w)).toContain('Fry · Augenmaß')
    await cell(w, 'Fry, Augenmaß').trigger('keydown', { key: 'ArrowDown' })
    expect(head(w)).toContain('Fry · Mische')
    expect(document.activeElement).toBe(cell(w, 'Fry, Mische').element)

    // The rim holds.
    await cell(w, 'Fry, Mische').trigger('keydown', { key: 'ArrowRight' })
    expect(head(w)).toContain('Fry · Mische')

    // Deselecting keeps the place: the arrows go on from there.
    await cell(w, 'Fry, Mische').trigger('click')
    expect(cell(w, 'Fry, Mische').attributes('tabindex')).toBe('0')
    await cell(w, 'Fry, Mische').trigger('keydown', { key: 'ArrowLeft' })
    expect(head(w)).toContain('Leel · Mische')
  })

  it('drops the selection when its player leaves', async () => {
    const w = make()
    await cell(w, 'Fry, Songblitz').trigger('click')
    await w.setProps({ members: [members[0]!] })
    expect(head(w)).toContain('Gewonnene Runden')
  })

  it('says so before the first round is finished', () => {
    const w = make({ rounds: [], points: {} })
    expect(w.text()).toContain('Noch keine Runde abgeschlossen')
    expect(w.find('[role="grid"]').exists()).toBe(false)
  })
})
