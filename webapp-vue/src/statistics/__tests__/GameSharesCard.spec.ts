import { describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { ref } from 'vue'
import GameSharesCard from '../GameSharesCard.vue'

// happy-dom has no layout; give the chart a 200 x 200 box.
vi.mock('@vueuse/core', () => ({ useElementSize: () => ({ width: ref(200), height: ref(200) }) }))

const shares = [
  { id: 'a', displayName: 'Alpha', rounds: 19 },
  { id: 'b', displayName: 'Beta', rounds: 15 },
  { id: 'c', displayName: 'Gamma', rounds: 8 },
]

const make = (s = shares) => mount(GameSharesCard, { props: { shares: s } })

describe('GameSharesCard', () => {
  it('heads with its title and the total', () => {
    const w = make()
    expect(w.text()).toContain('Spielverteilung')
    expect(w.text()).toContain('42 Runden')
  })

  it('says Runde for a single round', () => {
    expect(make([{ id: 'a', displayName: 'Alpha', rounds: 1 }]).text()).toContain('1 Runde')
    expect(make([{ id: 'a', displayName: 'Alpha', rounds: 1 }]).text()).not.toContain('1 Runden')
  })

  const centre = (w: ReturnType<typeof make>) => w.find('[data-test="game-shares-centre"]')
  const slice = (w: ReturnType<typeof make>, name: string) =>
    w.findAll('path').find((p) => p.attributes('aria-label')?.startsWith(name))!

  it('starts with nothing selected', () => {
    const w = make()
    expect(centre(w).exists()).toBe(false)
    expect(w.findAll('path[data-selected="true"]')).toHaveLength(0)
  })

  it('selects a tapped slice', async () => {
    const w = make()
    await slice(w, 'Beta').trigger('click')
    expect(centre(w).text()).toContain('Beta')
    expect(centre(w).text()).toContain('15 von 42')
  })

  it('takes the selection back on a second tap', async () => {
    const w = make()
    await slice(w, 'Beta').trigger('click')
    await slice(w, 'Beta').trigger('click')
    expect(centre(w).exists()).toBe(false)
    expect(w.findAll('path[data-selected="true"]')).toHaveLength(0)
  })

  it('empties the centre when the selected game disappears', async () => {
    const w = make()
    await slice(w, 'Beta').trigger('click')
    await w.setProps({ shares: [shares[0]!, shares[2]!] })
    expect(centre(w).exists()).toBe(false)
  })
})
