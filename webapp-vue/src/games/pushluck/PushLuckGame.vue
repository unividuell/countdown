<script setup lang="ts">
/**
 * Drückeberger: the board until my guess is in or the round closed, then the reveal. The one place
 * `unknown` becomes typed.
 *
 * `done` reads the guess, not the solution: phase two has none.
 */
import { computed } from 'vue'
import type { GameEmits, GameProps } from '@/games/GameProps'
import PushLuckBoard from './PushLuckBoard.vue'
import { asPushLuckPayload } from './types'

const props = defineProps<GameProps>()

const emit = defineEmits<GameEmits>()

const payload = computed(() => asPushLuckPayload(props.payload))
const submitted = computed(() => props.myGuess !== null && props.myGuess !== undefined)
const done = computed(() => props.closed === true || submitted.value)
</script>

<template>
  <p v-if="payload === null" class="text-sm text-on-surface-variant">
    Diese Runde lässt sich hier nicht anzeigen.
  </p>
  <PushLuckBoard
    v-else-if="!done"
    :payload="payload"
    :steps="props.steps ?? []"
    :disabled="props.disabled"
    :submitted="submitted"
    :award-rule="props.awardRule"
    :award-points="props.awardPoints"
    @skip="(stage) => emit('skip', stage)"
    @guess="(value) => emit('guess', value)"
  />
</template>
