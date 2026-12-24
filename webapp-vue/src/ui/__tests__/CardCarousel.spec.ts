import { afterEach, describe, expect, it, vi } from 'vitest'
import { enableAutoUnmount, mount } from '@vue/test-utils'
import CardCarousel from '../CardCarousel.vue'

enableAutoUnmount(afterEach)

const cards = [
  { id: 'a', label: 'Countdown' },
  { id: 'b', label: 'Spiele' },
  { id: 'c', label: 'Rang' },
]

const slots = { a: '<i>A</i>', b: '<i>B</i>', c: '<i>C</i>' }

// happy-dom has no layout: give the scroller a width and a scroll offset by hand.
function mountCarousel(list = cards, active = 0) {
  // In the document: the dots read their computed style.
  const w = mount(CardCarousel, {
    props: { cards: list, active },
    slots,
    attachTo: document.body,
  })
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

  describe('dots turning over', () => {
    afterEach(() => {
      Reflect.deleteProperty(Element.prototype, 'animate')
      vi.restoreAllMocks()
    })

    function stubAnimate() {
      const animate = vi.fn()
      Object.defineProperty(Element.prototype, 'animate', { value: animate, configurable: true })
      return animate
    }
    /** Which dot turned, from which opacity to which. */
    const turns = (w: ReturnType<typeof mountCarousel>['w'], animate: ReturnType<typeof vi.fn>) => {
      const marks = w.findAll('[data-test="carousel-dot-mark"]').map((m) => m.element)
      return animate.mock.calls.map(([frames], n) => {
        const { 0: first, [frames.length - 1]: last } = frames as Keyframe[]
        return [
          marks.indexOf(animate.mock.contexts[n] as HTMLElement),
          Number(first!.opacity),
          Number(last!.opacity),
        ]
      })
    }

    it('turns the old dot off and the new one on, and leaves the rest', async () => {
      const animate = stubAnimate()
      const { w } = mountCarousel()
      expect(animate).not.toHaveBeenCalled()

      await w.setProps({ active: 2 })
      expect(turns(w, animate)).toEqual([
        [0, 1, 0.4],
        [2, 0.4, 1],
      ])
    })

    it('only swaps the look in a background tab', async () => {
      const animate = stubAnimate()
      vi.spyOn(document, 'hidden', 'get').mockReturnValue(true)
      const { w } = mountCarousel()
      await w.setProps({ active: 1 })
      expect(animate).not.toHaveBeenCalled()
      const opacity = w
        .findAll<HTMLElement>('[data-test="carousel-dot-mark"]')
        .map((m) => m.element.style.opacity)
      expect(opacity).toEqual(['0.4', '1', '0.4'])
    })
  })

  describe('mouse drag', () => {
    const press = (x: number, pointerType = 'mouse') =>
      ({ pointerType, button: 0, buttons: 1, clientX: x, pointerId: 1 }) as const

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

    it('lets go of a press that was released outside', async () => {
      const { w, el } = mountCarousel()
      const scroller = w.find('[data-test="carousel-scroller"]')
      await scroller.trigger('pointerdown', press(200))
      // Back over the cards, the button long up.
      await scroller.trigger('pointermove', { ...press(100), buttons: 0 })
      expect(el.scrollLeft).toBe(0)
      await scroller.trigger('pointermove', press(50))
      expect(el.scrollLeft).toBe(0)
    })

    it('swallows no later click after a cancelled drag', async () => {
      const { w, scroller } = await drag(200, 100)
      await scroller.trigger('pointercancel', press(0))
      const click = new MouseEvent('click', { bubbles: true, cancelable: true })
      w.find('i').element.dispatchEvent(click)
      expect(click.defaultPrevented).toBe(false)
    })

    it('keeps snapping off when the next drag follows at once', async () => {
      vi.useFakeTimers()
      const { scroller } = await drag(200, 100)
      await scroller.trigger('pointerup', press(100))
      await vi.advanceTimersByTimeAsync(300)

      await scroller.trigger('pointerdown', press(200))
      await scroller.trigger('pointermove', press(100))
      await vi.advanceTimersByTimeAsync(300)
      expect(scroller.classes()).toContain('snap-none')
      vi.useRealTimers()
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
