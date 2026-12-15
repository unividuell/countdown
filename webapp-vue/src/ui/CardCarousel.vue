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
 */
import { prefersReducedMotion } from '@/ui/motion'
import { ref } from 'vue'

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
      class="flex snap-x snap-mandatory overflow-x-auto [scrollbar-width:none] sm:rounded-xl [&::-webkit-scrollbar]:hidden"
      @scroll.passive="onScroll"
    >
      <div v-for="card in cards" :key="card.id" class="w-full shrink-0 snap-start *:mx-0!">
        <slot :name="card.id" />
      </div>
    </div>

    <!-- pointer-events-none: the bar spans the card, so without it a swipe starting in the bottom
         44px would land on the bar instead of the scroller. Only the buttons take the pointer. -->
    <div
      data-test="carousel-dots"
      class="pointer-events-none absolute inset-x-0 bottom-0 flex h-11 items-center justify-center"
    >
      <button
        v-for="(card, i) in cards"
        :key="card.id"
        type="button"
        data-test="carousel-dot"
        class="pointer-events-auto flex h-11 w-11 cursor-pointer items-center justify-center"
        :aria-label="card.label"
        :aria-current="i === active ? 'true' : undefined"
        @click="goTo(i)"
      >
        <span
          class="size-3 rounded-full bg-inverse-on-surface transition-opacity"
          :class="i === active ? 'opacity-100' : 'opacity-40'"
        />
      </button>
    </div>
  </div>
</template>
