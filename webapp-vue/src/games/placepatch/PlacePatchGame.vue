<script setup lang="ts">
/**
 * `place-patch`: which card the round is on, and the one place `unknown` becomes typed.
 *
 * `skip` and `giveUp` are declared but never emitted — one stage, one attempt, and both exits are the
 * framework's. Declaring them keeps the contract the same shape for every game.
 */
import { computed } from 'vue'
import type { GameEmits, GameProps } from '@/games/GameProps'
import { useMyColorHex } from '@/games/useMyColorHex'
import { useRevealedLive } from '@/games/useRevealedLive'
import { myWin } from '@/games/verdict'
import type { SceneState } from '@/ui/sceneState'
import { useSealedAsset } from '@/ui/useSealedAsset'
import PlacePatchBoard from './PlacePatchBoard.vue'
import PlacePatchReveal from './PlacePatchReveal.vue'
import { scoreRows } from './scoreboard'
import {
  BOARD_ASSET,
  PATCH_ASSET,
  asPlacePatchPayload,
  asPlacePatchScene,
  asPlacePatchSolution,
  cellOf,
} from './types'

const props = defineProps<GameProps>()

const emit = defineEmits<GameEmits>()

const payload = computed(() => asPlacePatchPayload(props.payload))
const scene = computed(() => (props.sealed ? asPlacePatchScene(props.scene) : null))
const solution = computed(() => asPlacePatchSolution(props.solution, payload.value))

// Both are fetched sealed under the cover and opened when the reveal brings the keys — nothing loads
// on the scored clock.
const {
  state: boardState,
  src: boardSrc,
  retry: retryBoard,
} = useSealedAsset(() => props.assets, BOARD_ASSET)
const {
  state: patchState,
  src: patchSrc,
  retry: retryPatch,
} = useSealedAsset(() => props.assets, PATCH_ASSET)

function retry(): void {
  retryBoard()
  retryPatch()
}

/** The cover is ready only when both pictures are here; one failed picture fails it. */
const sceneState = computed<SceneState>(() => {
  if (boardState.value === 'failed' || patchState.value === 'failed') return 'failed'
  if (boardState.value === 'preparing' || patchState.value === 'preparing') return 'preparing'
  return 'ready'
})

const myColorHex = useMyColorHex(
  () => props.entries,
  () => props.mineUserId,
)

const rows = computed(() =>
  solution.value === null || payload.value === null
    ? []
    : scoreRows({
        entries: props.entries,
        solution: solution.value,
        layout: payload.value,
        awardRule: props.awardRule,
        mineUserId: props.mineUserId,
      }),
)

const live = computed(() => props.awardRule === 'CLOSEST_ONLY')

/** The gate is the right cell. */
const won = computed(() =>
  myWin({
    gated: !live.value,
    withinGate: (props.outcome as { correct?: boolean } | null)?.correct ?? null,
    rows: rows.value,
    mineUserId: props.mineUserId,
  }),
)

const hasRevealedLive = useRevealedLive(() => solution.value !== null)
</script>

<template>
  <p
    v-if="props.assets === undefined || (payload === null && scene === null)"
    class="text-sm text-on-surface-variant"
  >
    Diese Runde lässt sich hier nicht anzeigen.
  </p>
  <div v-else class="grid">
    <Transition
      enter-active-class="transition-opacity duration-500 delay-200 motion-reduce:transition-none"
      enter-from-class="opacity-0"
      leave-active-class="transition-opacity duration-300 motion-reduce:transition-none"
      leave-to-class="opacity-0"
    >
      <PlacePatchReveal
        v-if="solution && payload && boardSrc && patchSrc"
        class="[grid-area:1/1]"
        :payload="payload"
        :solution="solution"
        :rows="rows"
        :mine-user-id="props.mineUserId"
        :live="live"
        :animate="hasRevealedLive"
        :board-src="boardSrc"
        :patch-src="patchSrc"
        :won="won"
      />
      <PlacePatchBoard
        v-else
        class="[grid-area:1/1]"
        :payload="payload"
        :scene="scene"
        :sealed="props.sealed === true"
        :scene-state="sceneState"
        :board-src="boardSrc"
        :patch-src="patchSrc"
        :my-color-hex="myColorHex"
        :disabled="props.disabled"
        :submitted="cellOf(props.myGuess, payload)"
        :award-rule="props.awardRule"
        :award-points="props.awardPoints"
        @guess="(value) => emit('guess', value)"
        @reveal="emit('reveal')"
        @retry="retry"
      />
    </Transition>
  </div>
</template>
