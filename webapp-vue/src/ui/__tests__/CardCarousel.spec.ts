import { describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import CardCarousel from '../CardCarousel.vue'

const cards = [
  { id: 'a', label: 'Countdown' },
  { id: 'b', label: 'Spiele' },
  { id: 'c', label: 'Rang' },
]

const slots = { a: '<i>A</i>', b: '<i>B</i>', c: '<i>C</i>' }

// happy-dom has no layout: give the scroller a width and a scroll offset by hand.
function mountCarousel(list = cards, active = 0) {
  const w = mount(CardCarousel, { props: { cards: list, active }, slots })
  const el = w.find('[data-test="carousel-scroller"]').element as HTMLElement
  Object.defineProperty(el, 'clientWidth', { value: 300, configurable: true })
  el.scrollTo = vi.fn() as unknown as typeof el.scrollTo
  return { w, el }
}

describe('CardCarousel', () => {
  it('renders one dot per card', () => {
    const { w } = mountCarousel()
    expect(w.findAll('[data-test="carousel-dot"]')).toHaveLength(3)
    expect(w.find('[data-test="carousel-dot"]').attributes('aria-label')).toBe('Countdown')
  })

  it('renders each card in its slot', () => {
    const { w } = mountCarousel()
    expect(w.text()).toBe('ABC')
  })

  it('marks the active dot', () => {
    const { w } = mountCarousel(cards, 1)
    const dots = w.findAll('[data-test="carousel-dot"]')
    expect(dots.map((d) => d.attributes('aria-current'))).toEqual([undefined, 'true', undefined])
  })

  it('scrolls to a card on dot click', async () => {
    const { w, el } = mountCarousel()
    await w.findAll('[data-test="carousel-dot"]')[2]!.trigger('click')
    expect(el.scrollTo).toHaveBeenCalledWith({ left: 600, behavior: 'smooth' })
  })

  it('jumps instead of gliding under reduced motion', async () => {
    const original = window.matchMedia
    window.matchMedia = (() => ({ matches: true })) as unknown as typeof window.matchMedia
    try {
      const { w, el } = mountCarousel()
      await w.findAll('[data-test="carousel-dot"]')[1]!.trigger('click')
      expect(el.scrollTo).toHaveBeenCalledWith({ left: 300, behavior: 'auto' })
    } finally {
      window.matchMedia = original
    }
  })

  it('updates active on scroll', async () => {
    const { w, el } = mountCarousel()
    el.scrollLeft = 310
    await w.find('[data-test="carousel-scroller"]').trigger('scroll')
    expect(w.emitted('update:active')?.at(-1)).toEqual([1])
  })

  it('lets swipes through the dot bar, and only the dots take the pointer', () => {
    const { w } = mountCarousel()
    expect(w.find('[data-test="carousel-dots"]').classes()).toContain('pointer-events-none')
    for (const dot of w.findAll('[data-test="carousel-dot"]')) {
      expect(dot.classes()).toContain('pointer-events-auto')
    }
  })

  it('shows no dots and no scroller for a single card', () => {
    const w = mount(CardCarousel, { props: { cards: [cards[0]!] }, slots })
    expect(w.find('[data-test="carousel-dot"]').exists()).toBe(false)
    expect(w.find('[data-test="carousel-scroller"]').exists()).toBe(false)
    expect(w.text()).toBe('A')
  })
})
