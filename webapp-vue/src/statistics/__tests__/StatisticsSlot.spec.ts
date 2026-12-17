import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { nextTick } from 'vue'
import * as statistics from '@/api/statistics'
import type { EditionResponse, PointsHistory, RosterMemberResponse } from '@/api/types'
import CardCarousel from '@/ui/CardCarousel.vue'
import GameSharesCard from '../GameSharesCard.vue'
import GameWinsCard from '../GameWinsCard.vue'
import PointsCalendarCard from '../PointsCalendarCard.vue'
import PointsHistoryCard from '../PointsHistoryCard.vue'
import RecordsCard from '../RecordsCard.vue'
import StatisticsSlot from '../StatisticsSlot.vue'

enableAutoUnmount(afterEach)

const fry: RosterMemberResponse = {
  userId: 'u-fry',
  shortName: 'Fry',
  fullName: 'Fry',
  bgColorHex: '#336699',
  points: { stable: 1 },
  streak: 0,
}
const share = { id: 'guess-hue', displayName: 'Farbgespür', rounds: 1 }
const history: PointsHistory = {
  rounds: [{ number: -3, awardRule: 'ALL_QUALIFYING', game: 'Farbgespür' }],
  points: { 'u-fry': [1] },
}

const edition: EditionResponse = {
  id: 'e-1',
  label: null,
  targetAt: '2027-06-24T09:00:00Z',
  targetTimezone: 'Europe/Berlin',
  phaseTwoStartRound: null,
  gamesFromRound: -9,
  gamesUntilRound: 0,
  frozen: true,
}

const getShares = vi.spyOn(statistics, 'getGameShares')
const getPoints = vi.spyOn(statistics, 'getPointsHistory')
const getRecords = vi.spyOn(statistics, 'getRecords')

const record = {
  id: 'guess-hue',
  displayName: 'Farbgespür',
  higherIsBetter: false,
  records: { 'u-fry': 2 },
}

beforeEach(() => {
  getShares.mockReset().mockResolvedValue([share])
  getPoints.mockReset().mockResolvedValue(history)
  getRecords.mockReset().mockResolvedValue([record])
})

const make = (withCountdown: boolean, members = [fry]) =>
  mount(StatisticsSlot, {
    props: { slug: 'team', withCountdown, members, meId: 'u-fry', edition, currentRound: -2 },
  })
const cardIds = (w: ReturnType<typeof make>) =>
  w
    .getComponent(CardCarousel)
    .props('cards')
    .map((c) => c.id)

describe('StatisticsSlot before the target', () => {
  it('loads every statistic on the first swipe', async () => {
    const w = make(true)
    await flushPromises()
    expect(cardIds(w)).toEqual(['countdown', 'points', 'games', 'wins', 'calendar', 'records'])
    expect(getShares).not.toHaveBeenCalled()
    expect(getPoints).not.toHaveBeenCalled()
    expect(getRecords).not.toHaveBeenCalled()

    w.getComponent(CardCarousel).vm.$emit('update:active', 1)
    await flushPromises()
    expect(w.findComponent(GameSharesCard).exists()).toBe(true)
    expect(w.getComponent(GameWinsCard).props()).toEqual({ history, members: [fry] })
    expect(w.getComponent(PointsHistoryCard).props()).toMatchObject({ history, meId: 'u-fry' })
    expect(w.getComponent(PointsCalendarCard).props()).toMatchObject({
      history,
      edition,
      currentRound: -2,
    })
    expect(w.getComponent(RecordsCard).props()).toEqual({ games: [record], members: [fry] })
  })

  it('shows the calendar before the first round is finished', async () => {
    getPoints.mockResolvedValue({ rounds: [], points: {} })
    const w = make(true)
    w.getComponent(CardCarousel).vm.$emit('update:active', 1)
    await flushPromises()
    expect(w.findComponent(PointsCalendarCard).exists()).toBe(true)
  })

  // The carousel's first card may be empty; the dots sit on this ground, so it must be the card's.
  it.each([
    ['an empty answer', () => getShares.mockResolvedValue([])],
    ['a failed load', () => getShares.mockRejectedValue(new Error('boom'))],
  ])('keeps the card ground under the placeholder after %s', async (_name, arrange) => {
    arrange()
    const w = make(true)
    w.getComponent(CardCarousel).vm.$emit('update:active', 1)
    await flushPromises()

    const placeholder = w.get('[data-test="statistics-placeholder"]')
    expect(placeholder.classes()).toContain('bg-inverse-surface')
    expect(placeholder.classes()).toContain('sm:rounded-xl')
  })
})

describe('StatisticsSlot after the target', () => {
  it('shows the statistics without a swipe', async () => {
    const w = make(false)
    await flushPromises()
    expect(cardIds(w)).toEqual(['points', 'games', 'wins', 'calendar', 'records'])
  })

  it('drops a card that has nothing to show', async () => {
    getRecords.mockRejectedValue(new Error('boom'))
    const w = make(false)
    await flushPromises()
    expect(cardIds(w)).toEqual(['points', 'games', 'wins', 'calendar'])
    expect(w.findComponent(RecordsCard).exists()).toBe(false)
  })

  // A retry would turn the slot back into its placeholder, under the reader's thumb.
  it('keeps the carousel through a swipe after a failed load', async () => {
    getRecords.mockRejectedValue(new Error('boom'))
    const w = make(false)
    await flushPromises()
    const carousel = w.getComponent(CardCarousel).element

    w.getComponent(CardCarousel).vm.$emit('update:active', 2)
    await nextTick()
    expect(w.findComponent(CardCarousel).exists()).toBe(true)
    await flushPromises()
    expect(w.getComponent(CardCarousel).element).toBe(carousel)
    expect(getRecords).toHaveBeenCalledTimes(1)
  })

  it('drops the cards about players without a roster', async () => {
    const w = make(false, [])
    await flushPromises()
    expect(cardIds(w)).toEqual(['games'])
  })

  it('leaves nothing when all are empty', async () => {
    getShares.mockResolvedValue([])
    getPoints.mockResolvedValue({ rounds: [], points: {} })
    getRecords.mockResolvedValue([])
    const w = make(false)
    expect(w.find('[data-test="statistics-placeholder"]').exists()).toBe(true)
    await flushPromises()
    expect(w.find('[data-test="statistics-placeholder"]').exists()).toBe(false)
    expect(w.findComponent(CardCarousel).exists()).toBe(false)
  })
})
