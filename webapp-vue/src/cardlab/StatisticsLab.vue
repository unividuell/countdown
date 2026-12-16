<script setup lang="ts">
import { computed, ref } from 'vue'
import CardCarousel from '@/ui/CardCarousel.vue'
import CountdownCard from '@/communities/fallbacks/CountdownCard.vue'
import { countdownCard, statisticsCards } from '@/statistics/cards'
import GameSharesCard from '@/statistics/GameSharesCard.vue'
import GameWinsCard from '@/statistics/GameWinsCard.vue'
import PointsCalendarCard from '@/statistics/PointsCalendarCard.vue'
import PointsHistoryCard from '@/statistics/PointsHistoryCard.vue'
import RecordsCard from '@/statistics/RecordsCard.vue'
import { gameShareSamples } from './gameShareSamples'
import { sampleMembers, sampleWins } from './gameWinSamples'
import { sampleEdition, samplePointsHistory } from './pointsHistorySample'
import { sampleRecords } from './recordSamples'

const cards = [countdownCard, ...statisticsCards]
const active = ref(0)

const rounds = ref(42)
const players = ref(10)
/** Rounds to go, the running one included. */
const left = ref(1)
const switches = [
  {
    id: 'rounds',
    unit: 'Runden',
    value: rounds,
    options: Object.keys(gameShareSamples).map(Number),
  },
  { id: 'players', unit: 'Spieler', value: players, options: [6, 10, 15] },
  { id: 'left', unit: 'offen', value: left, options: [1, 20, 160] },
]

const shares = computed(() => gameShareSamples[rounds.value]!)
const members = computed(() => sampleMembers(players.value))
const wins = computed(() => sampleWins(shares.value, members.value))
const history = computed(() => samplePointsHistory(rounds.value, members.value, left.value))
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
      <GameWinsCard :games="wins" :members="members" />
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
