<script setup lang="ts">
/**
 * The card after the round: every run as a trail, in the board's frame so the switch does not
 * jump, and the table below.
 */
import { provideRevealTimeline } from '@/games/revealTimeline'
import PushLuckFrame from './PushLuckFrame.vue'
import PushLuckScoreboard from './PushLuckScoreboard.vue'
import PushLuckTrails from './PushLuckTrails.vue'
import type { ScoreRow } from './scoreboard'
import type { PushLuckSolution } from './types'

const props = defineProps<{
  /** N in phase one; `null` in phase two. */
  solution: PushLuckSolution | null
  rows: ScoreRow[]
  mineUserId: string | null
  live: boolean
  animate: boolean
}>()

// The board judged the run as it ended — burst, reached or secured: the reveal only lands the rows.
provideRevealTimeline({ animate: props.animate, won: () => null, judged: 'before' })
</script>

<template>
  <div data-test="push-luck-reveal" class="flex flex-col gap-6">
    <PushLuckFrame>
      <PushLuckTrails
        :rows="props.rows"
        :target="props.solution?.target ?? null"
        :mine-user-id="props.mineUserId"
      />
    </PushLuckFrame>

    <PushLuckScoreboard
      :rows="props.rows"
      :live="props.live"
      :target="props.solution?.target ?? null"
    />
  </div>
</template>
