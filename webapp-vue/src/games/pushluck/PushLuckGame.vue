<script setup lang="ts">
/**
 * Drückeberger: the board until my guess is in or the round closed, then the reveal. The one place
 * `unknown` becomes typed.
 *
 * `done` reads the guess, not the solution: phase two has none.
 */
import { computed, onBeforeUnmount, ref } from 'vue'
import type { GameEmits, GameProps } from '@/games/GameProps'
import { useRevealedLive } from '@/games/useRevealedLive'
import PushLuckBoard, { BURST_MS } from './PushLuckBoard.vue'
import PushLuckReveal from './PushLuckReveal.vue'
import { scoreRows } from './scoreboard'
import { asPushLuckPayload, asPushLuckSolution } from './types'

const props = defineProps<GameProps>()

const emit = defineEmits<GameEmits>()

const payload = computed(() => asPushLuckPayload(props.payload))
const solution = computed(() => asPushLuckSolution(props.solution))
const submitted = computed(() => props.myGuess !== null && props.myGuess !== undefined)
const done = computed(() => props.closed === true || submitted.value)

// A live burst hands in at once; the board stays until it has flashed, or the reveal would cut
// the flash short.
const bursting = ref(false)
let burstTimer: ReturnType<typeof setTimeout> | undefined

function onBurst(): void {
  bursting.value = true
  clearTimeout(burstTimer)
  burstTimer = setTimeout(() => (bursting.value = false), BURST_MS)
}

onBeforeUnmount(() => clearTimeout(burstTimer))

const rows = computed(() =>
  scoreRows({
    entries: props.entries,
    awardRule: props.awardRule,
    mineUserId: props.mineUserId,
    stepPercent: payload.value?.stepPercent ?? 0,
  }),
)

const live = computed(() => props.awardRule === 'CLOSEST_ONLY')

const hasRevealedLive = useRevealedLive(done)
</script>

<template>
  <p v-if="payload === null" class="text-sm text-on-surface-variant">
    Diese Runde lässt sich hier nicht anzeigen.
  </p>
  <PushLuckBoard
    v-else-if="!done || bursting"
    :payload="payload"
    :steps="props.steps ?? []"
    :disabled="props.disabled"
    :submitted="submitted"
    :award-rule="props.awardRule"
    :award-points="props.awardPoints"
    @skip="(stage) => emit('skip', stage)"
    @guess="(value) => emit('guess', value)"
    @burst="onBurst"
  />
  <PushLuckReveal
    v-else
    :solution="solution"
    :rows="rows"
    :mine-user-id="props.mineUserId"
    :live="live"
    :animate="hasRevealedLive"
  />
</template>
