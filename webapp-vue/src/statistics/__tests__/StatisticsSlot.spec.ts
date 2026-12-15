import { afterEach, describe, expect, it, vi } from 'vitest'
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import * as statistics from '@/api/statistics'
import CardCarousel from '@/ui/CardCarousel.vue'
import StatisticsSlot from '../StatisticsSlot.vue'

enableAutoUnmount(afterEach)

describe('StatisticsSlot', () => {
  // The carousel's first card may be empty; the dots sit on this ground, so it must be the card's.
  it.each([
    ['an empty answer', () => vi.spyOn(statistics, 'getGameShares').mockResolvedValue([])],
    [
      'a failed load',
      () => vi.spyOn(statistics, 'getGameShares').mockRejectedValue(new Error('boom')),
    ],
  ])('keeps the card ground under the carousel placeholder after %s', async (_name, arrange) => {
    arrange()
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const w = mount(StatisticsSlot, { props: { slug: 'team', withCountdown: true } })
    w.getComponent(CardCarousel).vm.$emit('update:active', 1)
    await flushPromises()

    const placeholder = w.get('[data-test="statistics-placeholder"]')
    expect(placeholder.classes()).toContain('bg-inverse-surface')
    expect(placeholder.classes()).toContain('sm:rounded-xl')
  })
})
