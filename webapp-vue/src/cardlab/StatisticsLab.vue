<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import CardCarousel from '@/ui/CardCarousel.vue'
import CountdownCard from '@/communities/fallbacks/CountdownCard.vue'
import { countdownCard, statisticsCards } from '@/statistics/cards'
import GameSharesCard from '@/statistics/GameSharesCard.vue'
import GameWinsCard from '@/statistics/GameWinsCard.vue'
import PointsCalendarCard from '@/statistics/PointsCalendarCard.vue'
import PointsHistoryCard from '@/statistics/PointsHistoryCard.vue'
import RecordsCard from '@/statistics/RecordsCard.vue'
import { gameShareSamples } from './gameShareSamples'
import { sampleMembers } from './sampleMembers'
import { sampleEdition, samplePointsHistory } from './pointsHistorySample'
import { sampleRecords } from './recordSamples'

const cards = [countdownCard, ...statisticsCards]
const active = ref(0)

const route = useRoute()
const router = useRouter()

// The options live in the URL, so a reload keeps them, e.g. `?rounds=42&left=20`. A default
// writes no key; a value the switch does not offer reads as the default.
function option(id: string, fallback: number, options: number[]) {
  return computed({
    get: () => {
      const n = Number(route.query[id])
      return options.includes(n) ? n : fallback
    },
    set: (n) => {
      const query = { ...route.query, [id]: String(n) }
      if (n === fallback) delete query[id]
      router.replace({ query })
    },
  })
}

const roundOptions = Object.keys(gameShareSamples).map(Number)
const playerOptions = [6, 10, 15]
const leftOptions = [1, 20, 160]
const rounds = option('rounds', 140, roundOptions)
const players = option('players', 10, playerOptions)
/** Rounds to go, the running one included. */
const left = option('left', 1, leftOptions)
const switches = [
  { id: 'rounds', unit: 'Runden', value: rounds, options: roundOptions },
  { id: 'players', unit: 'Spieler', value: players, options: playerOptions },
  { id: 'left', unit: 'offen', value: left, options: leftOptions },
]

const shares = computed(() => gameShareSamples[rounds.value]!)
const members = computed(() => sampleMembers(players.value))
const history = computed(() => samplePointsHistory(shares.value, members.value, left.value))
const records = computed(() => sampleRecords(shares.value, members.value))
const edition = computed(() => sampleEdition(rounds.value, left.value))
</script>

<template>
  <CardCarousel v-model:active="active" :cards="cards">
    <template #countdown>
      <CountdownCard days="58" hours="14" minutes="33" seconds="19" />
    </template>
    <template #points>
      <PointsHistoryCard :history="history" :members="members" :me-id="members[1]?.userId" />
    </template>
    <template #games>
      <GameSharesCard :shares="shares" />
    </template>
    <template #wins>
      <GameWinsCard :history="history" :members="members" />
    </template>
    <template #calendar>
      <PointsCalendarCard
        :history="history"
        :members="members"
        :edition="edition"
        :current-round="1 - left"
      />
    </template>
    <template #records>
      <RecordsCard :games="records" :members="members" />
    </template>
  </CardCarousel>

  <section class="mt-8 space-y-3 border-t border-outline pt-4">
    <div v-for="s in switches" :key="s.id" class="flex gap-3">
      <button
        v-for="n in s.options"
        :key="n"
        :data-test="`card-lab-${s.id}-${n}`"
        type="button"
        :aria-pressed="s.value.value === n"
        class="flex h-11 flex-1 cursor-pointer items-center justify-center rounded-md border border-outline px-3 text-sm hover:bg-surface-container"
        :class="{ 'bg-surface-container font-semibold': s.value.value === n }"
        @click="s.value.value = n"
      >
        {{ n }} {{ s.unit }}
      </button>
    </div>
  </section>
</template>
