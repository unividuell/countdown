import { describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { ref } from 'vue'
import DonutChart from '../DonutChart.vue'

// happy-dom has no layout; give the chart a 200 x 200 box.
vi.mock('@vueuse/core', () => ({ useElementSize: () => ({ width: ref(200), height: ref(200) }) }))

const slices = [
  { key: 'a', label: 'Alpha', value: 3 },
  { key: 'b', label: 'Beta', value: 1 },
]

const make = (selected: string | null = null) =>
  mount(DonutChart, {
    props: { slices, selected, label: 'Anteile' },
    slots: { default: '<span class="mid">Mitte</span>' },
  })

describe('DonutChart', () => {
  it('emits select with the slice key on tap', async () => {
    const w = make()
    await w.findAll('path')[1]!.trigger('click')
    expect(w.emitted('select')).toEqual([['b']])
  })

  it('marks the selected slice', () => {
    const w = make('a')
    const marked = w.findAll('path[data-selected="true"]')
    expect(marked).toHaveLength(1)
    expect(marked[0]!.attributes('aria-label')).toContain('Alpha')
  })

  it('renders the centre slot', () => {
    expect(make().find('.mid').text()).toBe('Mitte')
  })

  it('selects a focused slice on Enter and Space', async () => {
    const w = make()
    await w.findAll('path')[0]!.trigger('keydown', { key: 'Enter' })
    await w.findAll('path')[1]!.trigger('keydown', { key: ' ' })
    expect(w.emitted('select')).toEqual([['a'], ['b']])
  })
})
