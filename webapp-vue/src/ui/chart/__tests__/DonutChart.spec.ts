import { afterEach, describe, expect, it, vi } from 'vitest'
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
    expect(w.findAll('path').map((p) => p.attributes('aria-pressed'))).toEqual(['true', 'false'])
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

describe('DonutChart fan-out', () => {
  const original = window.IntersectionObserver
  afterEach(() => {
    window.IntersectionObserver = original
    vi.unstubAllGlobals()
  })

  const turns = (w: ReturnType<typeof make>) =>
    w.findAll('[data-test="donut-slice"]').map((g) => g.attributes('transform'))

  it('rests fully fanned where nothing reports visibility', () => {
    window.IntersectionObserver = undefined as unknown as typeof IntersectionObserver
    expect(turns(make())).toEqual(['rotate(0)', 'rotate(0)'])
  })

  it('waits folded until it comes into view, then fans out', async () => {
    let report: (visible: boolean) => void = () => {}
    window.IntersectionObserver = class {
      constructor(cb: IntersectionObserverCallback) {
        report = (visible) =>
          cb([{ intersectionRatio: Number(visible) } as IntersectionObserverEntry], this as never)
      }
      observe() {}
      disconnect() {}
    } as unknown as typeof IntersectionObserver
    // One frame jumps straight to the end of the fan.
    let now = 0
    vi.stubGlobal('requestAnimationFrame', (f: FrameRequestCallback) => {
      now += 10_000
      queueMicrotask(() => f(now))
      return 1
    })

    const w = make()
    // Beta (1 of 4) starts three quarters round: folded back by about 270°.
    expect(turns(w)[1]).toMatch(/^rotate\(-2(69|70)/)
    expect(w.find('div').attributes('inert')).toBeDefined()

    report(true)
    await new Promise((r) => setTimeout(r))
    await w.vm.$nextTick()
    expect(turns(w)).toEqual(['rotate(0)', 'rotate(0)'])
    expect(w.find('div').attributes('inert')).toBeUndefined()
  })
})
