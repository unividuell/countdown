import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import type { GameRecords, RosterMemberResponse } from '@/api/types'
import RecordsCard from '../RecordsCard.vue'

const member = (userId: string, shortName: string): RosterMemberResponse => ({
  userId,
  shortName,
  fullName: `${shortName} Voll`,
  bgColorHex: '#336699',
  points: { stable: 0 },
  streak: 0,
})
const members = [member('u-leela', 'LEEL'), member('u-fry', 'FRY')]

const games: GameRecords[] = [
  {
    id: 'stack-floor',
    displayName: 'Hochstapler',
    higherIsBetter: true,
    records: { 'u-fry': 49 },
  },
  {
    id: 'guess-hue',
    displayName: 'Farbgespür',
    higherIsBetter: false,
    records: { 'u-fry': 2.9, 'u-leela': 38.7 },
  },
  {
    id: 'mix-color',
    displayName: 'Mische',
    higherIsBetter: false,
    records: { 'u-fry': 1.3, 'u-leela': 1.3 },
  },
]

const make = (g = games) => mount(RecordsCard, { props: { games: g, members } })
type Card = ReturnType<typeof make>
const head = (w: Card) => w.get('[data-test="statistic-head"]').text()
const field = (w: Card, id: string) => w.get(`[data-test="record-${id}"]`)
const chip = (w: Card, name: string) =>
  w.findAll('[data-test="records-legend"] button').find((b) => b.text() === name)!

describe('RecordsCard', () => {
  it('starts on the best of all, with who holds it', () => {
    const w = make()
    expect(head(w)).toContain('Rekorde')
    expect(head(w)).toContain('3 Spiele')
    expect(field(w, 'guess-hue').text()).toContain('FRY')
    expect(field(w, 'guess-hue').text()).toContain('2,9°')
    // Level: how many, not one of them.
    expect(field(w, 'mix-color').text()).toContain('2×')
  })

  it('shows a tapped player’s records and ranks', async () => {
    const w = make()
    await chip(w, 'LEEL').trigger('click')
    expect(head(w)).toContain('LEEL')
    expect(head(w)).toContain('2 Rekorde, 1× Bestwert')
    expect(field(w, 'guess-hue').text()).toContain('2.')
    expect(field(w, 'guess-hue').text()).toContain('38,7°')
    expect(field(w, 'stack-floor').text()).toContain('–')

    const mark = (id: string) => field(w, id).get('[data-test="record-value"]').classes()
    expect(mark('mix-color')).toContain('bg-chart-mark')
    expect(mark('guess-hue')).not.toContain('bg-chart-mark')

    await chip(w, 'LEEL').trigger('click')
    expect(head(w)).toContain('3 Spiele')
  })

  it('says what a tapped game measures, until the next tap', async () => {
    const w = make()
    await field(w, 'guess-hue').trigger('click')
    expect(head(w)).toContain('Farbgespür')
    expect(head(w)).toContain('Abstand auf dem Farbkreis')
    await field(w, 'guess-hue').trigger('click')
    expect(head(w)).toContain('Rekorde')

    // A player takes the head over.
    await field(w, 'guess-hue').trigger('click')
    await chip(w, 'FRY').trigger('click')
    expect(head(w)).toContain('3 Rekorde')
  })

  it('places a dot per player, the best on the far right', () => {
    const dots = field(make(), 'guess-hue').findAll('[data-test="record-dot"]')
    const lefts = dots.map((d) =>
      parseFloat((d.element as HTMLElement).style.getPropertyValue('--closeness')),
    )
    expect(lefts[0]).toBe(100)
    expect(lefts[1]).toBeCloseTo((2.9 / 38.7) * 100)
  })

  it('starts both columns’ dots together, row by row', () => {
    // Six games: five rows at least, so the sixth heads the second column.
    const six = Array.from({ length: 6 }, (_, i) => ({ ...games[0]!, id: `g${i}` }))
    const at = (w: Card) =>
      six.map((g) => field(w, g.id).get('[data-test="record-dot"]').attributes('data-enter'))
    expect(at(make(six))).toEqual(['0', '0.25', '0.5', '0.75', '1', '0'])
  })

  it('says so before the first record', () => {
    expect(make([]).text()).toContain('Noch kein Rekord')
  })
})
