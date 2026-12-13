/**
 * Carries a grid cell's height from the leaving card to the entering one, so the page below slides
 * instead of jumping. Hooks for `<Transition>`; both cards share the cell (`[grid-area:1/1]`) and
 * sit at its top (`self-start`), so each reports its own height.
 *
 *   before-leave   pin the cell at the old card's height
 *   enter          next frame: ease the pin to the new card's height
 *   after-enter    unpin
 *
 * Reduced motion: no pin, the height changes at once like the cards.
 */
export const HEIGHT_MS = 500

export function heightTween(cell: () => HTMLElement | null) {
  const reduced = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true

  function onBeforeLeave(): void {
    const el = cell()
    if (!el || reduced()) return

    el.style.height = `${el.offsetHeight}px`
    // The taller card must not spill over what follows while the cell shrinks.
    el.style.overflowY = 'clip'
  }

  function onEnter(card: Element): void {
    const el = cell()
    if (!el || !el.style.height) return

    const to = (card as HTMLElement).offsetHeight
    requestAnimationFrame(() => {
      el.style.transition = `height ${HEIGHT_MS}ms ease-in-out`
      el.style.height = `${to}px`
    })
  }

  function onAfterEnter(): void {
    const el = cell()
    if (!el) return

    el.style.height = ''
    el.style.transition = ''
    el.style.overflowY = ''
  }

  return { onBeforeLeave, onEnter, onAfterEnter }
}
