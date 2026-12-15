<script setup lang="ts">
import { computed, ref } from 'vue'
import CardCarousel from '@/ui/CardCarousel.vue'
import CountdownCard from '@/communities/fallbacks/CountdownCard.vue'
import GameSharesCard from '@/statistics/GameSharesCard.vue'
import { gameShareSamples } from './gameShareSamples'

// Mirrors the cards of `StatisticsSlot`.
const cards = [
  { id: 'countdown', label: 'Countdown' },
  { id: 'games', label: 'Spielverteilung' },
]

const active = ref(0)

const roundCounts = Object.keys(gameShareSamples).map(Number)
const rounds = ref(42)
const shares = computed(() => gameShareSamples[rounds.value]!)
</script>

<template>
  <CardCarousel v-model:active="active" :cards="cards">
    <template #countdown>
      <CountdownCard days="58" hours="14" minutes="33" seconds="19" />
    </template>
    <template #games>
      <GameSharesCard :shares="shares" />
    </template>
  </CardCarousel>

  <section class="mt-8 space-y-3 border-t border-outline pt-4">
    <div class="flex gap-3">
      <button
        v-for="n in roundCounts"
        :key="n"
        :data-test="`card-lab-rounds-${n}`"
        type="button"
        :aria-pressed="rounds === n"
        class="flex h-11 flex-1 cursor-pointer items-center justify-center rounded-md border border-outline px-3 text-sm hover:bg-surface-container"
        :class="{ 'bg-surface-container font-semibold': rounds === n }"
        @click="rounds = n"
      >
        {{ n }} Runden
      </button>
    </div>
  </section>
</template>
