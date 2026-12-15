<script setup lang="ts">
/**
 * The statistics under the round card or the poster.
 *
 *     withCountdown (before the target)      alone (after the target)
 *     ┌ countdown │ games ┐ carousel          ┌ games ┐
 *
 * Carousel: the shares load once the games card is swiped to. Alone: on mount.
 */
import { computed, watch } from 'vue'
import CardCarousel from '@/ui/CardCarousel.vue'
import GameSharesCard from './GameSharesCard.vue'
import { useGameShares } from './useGameShares'

const props = defineProps<{ slug: string; withCountdown: boolean }>()

const active = defineModel<number>('active', { default: 0 })

const { shares, state, load } = useGameShares(props.slug)

const cards = [
  { id: 'countdown', label: 'Countdown' },
  { id: 'games', label: 'Spielverteilung' },
]

// The slot is a swipe away or the only card: fetch when it comes into reach.
if (!props.withCountdown) void load()
watch(active, (i) => {
  if (i === 1) void load()
})

// Alone, a failed or empty answer leaves nothing to show. In the carousel the square stays, so the
// carousel does not change shape under the reader's thumb.
const hasShares = computed(() => state.value === 'ready' && (shares.value?.length ?? 0) > 0)
const showAlone = computed(
  () => state.value === 'loading' || state.value === 'idle' || hasShares.value,
)
</script>

<template>
  <CardCarousel v-if="withCountdown" v-model:active="active" class="mt-6" :cards="cards">
    <template #countdown><slot name="countdown" /></template>
    <template #games>
      <GameSharesCard v-if="hasShares" :shares="shares!" />
      <!-- Card ground: the dots sit on it, and are unreadable on the page's surface. -->
      <div
        v-else
        data-test="statistics-placeholder"
        class="round-bleed aspect-square bg-inverse-surface sm:rounded-xl"
      />
    </template>
  </CardCarousel>

  <div v-else-if="showAlone" class="mt-6">
    <GameSharesCard v-if="hasShares" :shares="shares!" />
    <div v-else data-test="statistics-placeholder" class="round-bleed aspect-square" />
  </div>
</template>
