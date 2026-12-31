import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import StatisticCard from '../StatisticCard.vue'

const make = (props = {}) =>
  mount(StatisticCard, {
    props,
    slots: { default: '<p data-test="chart" />', action: '<button />' },
  })

describe('StatisticCard', () => {
  it('heads the chart with a title, a detail and an action', () => {
    const w = make({ title: 'Rekorde', detail: '3 Spiele' })
    const head = w.get('[data-test="statistic-head"]')
    expect(head.findAll('span').map((s) => s.text())).toEqual(['Rekorde', '3 Spiele'])
    expect(head.find('button').exists()).toBe(true)
    expect(w.find('[data-test="chart"]').exists()).toBe(true)
  })

  it('says why there is nothing to show instead', () => {
    const w = make({ title: 'Rekorde', empty: 'Noch kein Rekord.' })
    expect(w.text()).toBe('Noch kein Rekord.')
    expect(w.find('[data-test="statistic-head"]').exists()).toBe(false)
    expect(w.find('[data-test="chart"]').exists()).toBe(false)
  })

  it('is the bare ground without a title', () => {
    const w = mount(StatisticCard)
    expect(w.element.children).toHaveLength(0)
    expect(w.classes()).toContain('bg-inverse-surface')
  })

  // The carousel lays its dots over the card's last 44px.
  it('keeps its bottom free for the dots', () => {
    expect(make().classes()).toContain('pb-[44px]')
  })
})
