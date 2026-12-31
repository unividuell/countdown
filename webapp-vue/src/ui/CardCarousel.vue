<script setup lang="ts">
/**
 * Square cards side by side, one in view, navigated by dots only.
 *
 *     ┌───────────────┐ ┌───────────────┐
 *     │   card 0      │ │   card 1      │   native scroll-snap, no arrows
 *     │               │ │               │
 *     │    ● ○ ○      │ │               │   dots over the card's bottom 44px
 *     └───────────────┘ └───────────────┘
 *
 * The cards keep 44px free at the bottom for the dots. A single card needs neither scroller nor
 * dots and renders as is.
 *
 * A finger swipes natively. A mouse has no swipe, so it drags: the cards follow the pointer with
 * snapping off, and on release settle on the next card once dragged past `FLIP` of a card's width,
 * else back. The click that ends a drag is swallowed — it would land on a donut slice.
 *
 * The dots turn over like those of the flip-dot boards: the old one off, the new one on.
 */
import { ref, useTemplateRef, watch } from 'vue'
import { FLIP_MS, flipFrames } from '@/ui/flipdot/board'
import { inBackground, prefersReducedMotion } from '@/ui/motion'

defineProps<{ cards: { id: string; label: string }[] }>()

const active = defineModel<number>('active', { default: 0 })

const scroller = ref<HTMLElement | null>(null)

// Scrolling is the source of truth: a swipe and a dot click both end in a scroll event.
function onScroll() {
  const el = scroller.value
  if (!el || el.clientWidth === 0) return
  active.value = Math.round(el.scrollLeft / el.clientWidth)
}

function goTo(i: number) {
  const el = scroller.value
  if (!el) return
  el.scrollTo({ left: i * el.clientWidth, behavior: prefersReducedMotion() ? 'auto' : 'smooth' })
}

const LIT = 1
const UNLIT = 0.4
const dots = useTemplateRef<HTMLElement>('dots')

// Runs before the render, so a dot's computed style is still its old look, or wherever its last
// flip has got to: a jump over several cards passes a dot on before it has finished turning.
watch(active, (now, before) => {
  if (prefersReducedMotion() || inBackground()) return

  const marks = dots.value?.querySelectorAll<HTMLElement>('[data-test="carousel-dot-mark"]')
  for (const i of [before, now]) {
    const mark = marks?.[i]
    if (typeof mark?.animate !== 'function') continue
    const { opacity, transform } = getComputedStyle(mark)
    mark.animate(flipFrames({ opacity, transform }, { opacity: i === now ? LIT : UNLIT }), {
      duration: FLIP_MS,
      easing: 'ease-in-out',
    })
  }
})

/** Past this, a press is a drag, not a click. */
const SLOP_PX = 4
/** Share of a card's width a drag must cover to flip to the neighbour. */
const FLIP = 0.15

// The running mouse drag; `null` between drags. `moved` is set once the slop is passed.
let press: { x: number; left: number; moved: boolean } | null = null
const dragging = ref(false)
let snapBack: number | undefined

function onPointerDown(e: PointerEvent) {
  const el = scroller.value
  if (!el || e.pointerType !== 'mouse' || e.button !== 0) return
  press = { x: e.clientX, left: el.scrollLeft, moved: false }
  swallowClick = false // a drag let go outside the scroller left one over
}

function onPointerMove(e: PointerEvent) {
  const el = scroller.value
  if (!el || !press) return
  // Released outside before the slop, so nothing was captured and no `pointerup` came.
  if (e.buttons === 0) {
    press = null
    return
  }

  const dx = e.clientX - press.x
  if (!press.moved) {
    if (Math.abs(dx) <= SLOP_PX) return
    press.moved = true
    window.clearTimeout(snapBack) // of the drag just before
    dragging.value = true
    try {
      el.setPointerCapture(e.pointerId)
    } catch {
      // Not tracked by the browser: the drag still works, only not past the scroller's edge.
    }
  }

  el.scrollLeft = press.left - dx
}

function onPointerUp(e: PointerEvent) {
  const el = scroller.value
  const done = press
  press = null
  if (!el || !done?.moved) return

  // e.g. width 300, start on card 0, dragged 100px left → past 45px → card 1.
  const from = Math.round(done.left / el.clientWidth)
  const dx = e.clientX - done.x
  // A cancelled drag carries no position worth trusting: back to where it began.
  const flips = e.type !== 'pointercancel' && Math.abs(dx) > el.clientWidth * FLIP
  const step = flips ? -Math.sign(dx) : 0
  const last = el.children.length - 1
  goTo(Math.min(last, Math.max(0, from + step)))

  // Snapping returns once the glide has had its time; turning it on mid-glide would jump.
  snapBack = window.setTimeout(() => (dragging.value = false), 400)
  swallowClick = e.type === 'pointerup' // a cancelled drag ends in no click
}

// The click that ends a drag is no click.
let swallowClick = false
function onClickCapture(e: MouseEvent) {
  if (!swallowClick) return
  swallowClick = false
  e.preventDefault()
  e.stopPropagation()
}
</script>

<template>
  <slot v-if="cards.length === 1" :name="cards[0]!.id" />

  <!-- The wrapper bleeds like a lone card would, so the scroller and the dots share its width.
       The cards sit inside it and must not bleed again: `*:mx-0!` cancels their own `round-bleed`
       margin, otherwise each card would shift 16px left and clip. -->
  <div v-else class="round-bleed relative">
    <div
      ref="scroller"
      data-test="carousel-scroller"
      class="flex overflow-x-auto [scrollbar-width:none] sm:rounded-xl [&::-webkit-scrollbar]:hidden"
      :class="
        dragging ? 'cursor-grabbing snap-none select-none' : 'cursor-grab snap-x snap-mandatory'
      "
      @scroll.passive="onScroll"
      @pointerdown="onPointerDown"
      @pointermove="onPointerMove"
      @pointerup="onPointerUp"
      @pointercancel="onPointerUp"
      @click.capture="onClickCapture"
      @dragstart.prevent
    >
      <div v-for="card in cards" :key="card.id" class="w-full shrink-0 snap-start *:mx-0!">
        <slot :name="card.id" />
      </div>
    </div>

    <!-- pointer-events-none: the bar spans the card, so without it a swipe starting in the bottom
         44px would land on the bar instead of the scroller. Only the buttons take the pointer. -->
    <div
      ref="dots"
      data-test="carousel-dots"
      class="pointer-events-none absolute inset-x-0 bottom-0 flex h-11 items-center justify-center"
    >
      <button
        v-for="(card, i) in cards"
        :key="card.id"
        type="button"
        data-test="carousel-dot"
        class="pointer-events-auto flex h-11 w-6 cursor-pointer items-center justify-center"
        :aria-label="card.label"
        :aria-current="i === active ? 'true' : undefined"
        @click="goTo(i)"
      >
        <span
          data-test="carousel-dot-mark"
          class="size-3 rounded-full bg-inverse-on-surface"
          :style="{ opacity: i === active ? LIT : UNLIT }"
        />
      </button>
    </div>
  </div>
</template>
