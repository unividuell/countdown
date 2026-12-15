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

  it('sets the dots close together', () => {
    const { w } = mountCarousel()
    expect(w.find('[data-test="carousel-dot"]').classes()).toContain('w-6')
  })

  describe('mouse drag', () => {
    const press = (x: number, pointerType = 'mouse') =>
      ({ pointerType, button: 0, clientX: x, pointerId: 1 }) as const

    async function drag(from: number, to: number, pointerType = 'mouse') {
      const m = mountCarousel()
      const scroller = m.w.find('[data-test="carousel-scroller"]')
      await scroller.trigger('pointerdown', press(from, pointerType))
      await scroller.trigger('pointermove', press(to, pointerType))
      return { ...m, scroller }
    }

    it('moves the cards with the mouse', async () => {
      const { el } = await drag(200, 100)
      expect(el.scrollLeft).toBe(100)
    })

    it('turns snapping off entirely while dragging', async () => {
      // `snap-x` beside `snap-none` wins and leaves proximity snapping on: the card sticks.
      const { scroller } = await drag(200, 100)
      expect(scroller.classes()).not.toContain('snap-x')
      expect(scroller.classes()).toContain('snap-none')
    })

    it('settles on the next card past a short distance', async () => {
      const { el, scroller } = await drag(200, 100)
      await scroller.trigger('pointerup', press(100))
      expect(el.scrollTo).toHaveBeenCalledWith({ left: 300, behavior: 'smooth' })
    })

    it('settles back on a nudge', async () => {
      const { el, scroller } = await drag(200, 180)
      await scroller.trigger('pointerup', press(180))
      expect(el.scrollTo).toHaveBeenCalledWith({ left: 0, behavior: 'smooth' })
    })

    it('swallows the click that ends a drag', async () => {
      const { w, scroller } = await drag(200, 100)
      await scroller.trigger('pointerup', press(100))
      const click = new MouseEvent('click', { bubbles: true, cancelable: true })
      w.find('i').element.dispatchEvent(click)
      expect(click.defaultPrevented).toBe(true)
    })

    it('settles back when the browser cancels the drag', async () => {
      const { el, scroller } = await drag(200, 100)
      await scroller.trigger('pointercancel', press(0))
      expect(el.scrollTo).toHaveBeenCalledWith({ left: 0, behavior: 'smooth' })
    })

    it('leaves touch to the browser', async () => {
      const { el, scroller } = await drag(200, 100, 'touch')
      await scroller.trigger('pointerup', press(100, 'touch'))
      expect(el.scrollLeft).toBe(0)
      expect(el.scrollTo).not.toHaveBeenCalled()
    })
  })

  it('shows no dots and no scroller for a single card', () => {
    const w = mount(CardCarousel, { props: { cards: [cards[0]!] }, slots })
    expect(w.find('[data-test="carousel-dot"]').exists()).toBe(false)
    expect(w.find('[data-test="carousel-scroller"]').exists()).toBe(false)
    expect(w.text()).toBe('A')
  })
})
