<script setup lang="ts">
/**
 * The statistics under the round card or the poster, one card each.
 *
 *     withCountdown (before the target)      ┌ countdown │ points │ games │ … ┐
 *     alone (after the target)               ┌ points │ games │ … ┐
 *
 * With the countdown: everything loads on the first swipe. Alone: on mount.
 */
import { computed, watch } from 'vue'
import { getGameShares, getGameWins, getPointsHistory, getRecords } from '@/api/statistics'
import type { EditionResponse, RosterMemberResponse } from '@/api/types'
import CardCarousel from '@/ui/CardCarousel.vue'
import { countdownCard, statisticsCards } from './cards'
import GameSharesCard from './GameSharesCard.vue'
import GameWinsCard from './GameWinsCard.vue'
import PointsCalendarCard from './PointsCalendarCard.vue'
import PointsHistoryCard from './PointsHistoryCard.vue'
import RecordsCard from './RecordsCard.vue'
import { useStatistic } from './useStatistic'

const props = defineProps<{
  slug: string
  withCountdown: boolean
  /** The roster as shown on the page; the cards list the players in its order. */
  members: RosterMemberResponse[]
  /** The viewer, whom the points history starts on. */
  meId?: string | undefined
  /** The run and where it stands, for the calendar. */
  edition: EditionResponse
  currentRound: number
}>()

const active = defineModel<number>('active', { default: 0 })

const points = useStatistic(() => getPointsHistory(props.slug))
const shares = useStatistic(() => getGameShares(props.slug))
const wins = useStatistic(() => getGameWins(props.slug))
const records = useStatistic(() => getRecords(props.slug))
const statistics = [points, shares, wins, records]
const loadAll = () => statistics.forEach((s) => void s.load())

if (!props.withCountdown) loadAll()
watch(active, (i) => {
  if (i > 0) loadAll()
})

const hasPoints = computed(
  () => (points.data.value?.rounds.length ?? 0) > 0 && props.members.length > 0,
)
const filled = computed<Record<string, boolean>>(() => ({
  points: hasPoints.value,
  calendar: hasPoints.value,
  games: (shares.data.value?.length ?? 0) > 0,
  wins: (wins.data.value?.length ?? 0) > 0 && props.members.length > 0,
  records: (records.data.value?.length ?? 0) > 0 && props.members.length > 0,
}))
const settling = computed(() =>
  statistics.some((s) => s.state.value === 'idle' || s.state.value === 'loading'),
)

// With the countdown every card keeps its square, so the carousel does not change shape under the
// reader's thumb. Alone, a failed or empty answer leaves nothing to show, so its card goes.
const cards = computed(() => {
  if (props.withCountdown) return [countdownCard, ...statisticsCards]
  return settling.value ? [] : statisticsCards.filter((c) => filled.value[c.id])
})
</script>

<template>
  <div v-if="cards.length > 0" class="mt-6">
    <CardCarousel v-model:active="active" :cards="cards">
      <template #countdown><slot name="countdown" /></template>

      <!-- Placeholders in the card ground: the dots sit on it, and are unreadable on the page's
           surface. -->
      <template #points>
        <!-- An empty answer still has something to say, here and for the wins: no round is finished
             yet. -->
        <PointsHistoryCard
          v-if="points.state.value === 'ready' && members.length > 0"
          :history="points.data.value!"
          :members="members"
          :me-id="meId"
        />
        <div
          v-else
          data-test="statistics-placeholder"
          class="round-bleed aspect-square bg-inverse-surface sm:rounded-xl"
        />
      </template>
      <template #games>
        <GameSharesCard v-if="filled.games" :shares="shares.data.value!" />
        <div
          v-else
          data-test="statistics-placeholder"
          class="round-bleed aspect-square bg-inverse-surface sm:rounded-xl"
        />
      </template>
      <template #wins>
        <GameWinsCard
          v-if="wins.state.value === 'ready' && members.length > 0"
          :games="wins.data.value!"
          :members="members"
        />
        <div
          v-else
          data-test="statistics-placeholder"
          class="round-bleed aspect-square bg-inverse-surface sm:rounded-xl"
        />
      </template>
      <template #calendar>
        <!-- Worth a look before the first round is finished: the run and its target are known. -->
        <PointsCalendarCard
          v-if="points.state.value === 'ready' && members.length > 0"
          :history="points.data.value!"
          :members="members"
          :edition="edition"
          :current-round="currentRound"
        />
        <div
          v-else
          data-test="statistics-placeholder"
          class="round-bleed aspect-square bg-inverse-surface sm:rounded-xl"
        />
      </template>
      <template #records>
        <RecordsCard
          v-if="records.state.value === 'ready' && members.length > 0"
          :games="records.data.value!"
          :members="members"
        />
        <div
          v-else
          data-test="statistics-placeholder"
          class="round-bleed aspect-square bg-inverse-surface sm:rounded-xl"
        />
      </template>
    </CardCarousel>
  </div>

  <div v-else-if="settling" class="mt-6">
    <div data-test="statistics-placeholder" class="round-bleed aspect-square" />
  </div>
</template>
