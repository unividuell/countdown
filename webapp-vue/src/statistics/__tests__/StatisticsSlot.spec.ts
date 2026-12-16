import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import * as statistics from '@/api/statistics'
import type { PointsHistory, RosterMemberResponse } from '@/api/types'
import CardCarousel from '@/ui/CardCarousel.vue'
import GameSharesCard from '../GameSharesCard.vue'
import GameWinsCard from '../GameWinsCard.vue'
import PointsHistoryCard from '../PointsHistoryCard.vue'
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
const win = { ...share, wins: { 'u-fry': 1 } }
const history: PointsHistory = {
  rounds: [{ number: -3, awardRule: 'ALL_QUALIFYING' }],
  points: { 'u-fry': [1] },
}

const getShares = vi.spyOn(statistics, 'getGameShares')
const getWins = vi.spyOn(statistics, 'getGameWins')
const getPoints = vi.spyOn(statistics, 'getPointsHistory')

beforeEach(() => {
  getShares.mockReset().mockResolvedValue([share])
  getWins.mockReset().mockResolvedValue([win])
  getPoints.mockReset().mockResolvedValue(history)
})

const make = (withCountdown: boolean, members = [fry]) =>
  mount(StatisticsSlot, { props: { slug: 'team', withCountdown, members, meId: 'u-fry' } })
const cardIds = (w: ReturnType<typeof make>) =>
  w
    .getComponent(CardCarousel)
    .props('cards')
    .map((c) => c.id)

describe('StatisticsSlot before the target', () => {
  it('loads every statistic on the first swipe', async () => {
    const w = make(true)
    await flushPromises()
    expect(cardIds(w)).toEqual(['countdown', 'points', 'games', 'wins'])
    expect(getShares).not.toHaveBeenCalled()
    expect(getWins).not.toHaveBeenCalled()
    expect(getPoints).not.toHaveBeenCalled()

    w.getComponent(CardCarousel).vm.$emit('update:active', 1)
    await flushPromises()
    expect(w.findComponent(GameSharesCard).exists()).toBe(true)
    expect(w.getComponent(GameWinsCard).props('members')).toEqual([fry])
    expect(w.getComponent(PointsHistoryCard).props()).toMatchObject({ history, meId: 'u-fry' })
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
    expect(cardIds(w)).toEqual(['points', 'games', 'wins'])
  })

  it('drops a card that has nothing to show', async () => {
    getWins.mockRejectedValue(new Error('boom'))
    const w = make(false)
    await flushPromises()
    expect(cardIds(w)).toEqual(['points', 'games'])
    expect(w.findComponent(GameWinsCard).exists()).toBe(false)
  })

  it('drops the cards about players without a roster', async () => {
    const w = make(false, [])
    await flushPromises()
    expect(cardIds(w)).toEqual(['games'])
  })

  it('leaves nothing when all are empty', async () => {
    getShares.mockResolvedValue([])
    getWins.mockResolvedValue([])
    getPoints.mockResolvedValue({ rounds: [], points: {} })
    const w = make(false)
    expect(w.find('[data-test="statistics-placeholder"]').exists()).toBe(true)
    await flushPromises()
    expect(w.find('[data-test="statistics-placeholder"]').exists()).toBe(false)
    expect(w.findComponent(CardCarousel).exists()).toBe(false)
  })
})
