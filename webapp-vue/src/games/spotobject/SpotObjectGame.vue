<script setup lang="ts">
/**
 * `spot-object`: which card the round is on, and the one place `unknown` becomes typed.
 *
 * Unlike `find-pattern` this game has no solution to watch for — there is no round secret at all. The
 * switch is the server's own rule for `others`, in both of its halves: `hasGuessed || closed`.
 * While the round runs, my own finished entry opens everyone's tips; once it is closed they are
 * open to everyone, and a closed round must never put a live map on screen again.
 */
import { computed, ref, useTemplateRef, watch } from 'vue'
import { clearDraft, deviceStorage, sweepDrafts } from '@/games/drafts'
import type { GameEmits, GameProps } from '@/games/GameProps'
import { useRevealedLive } from '@/games/useRevealedLive'
import RevealCover from '@/ui/RevealCover.vue'
import type { SceneState } from '@/ui/sceneState'
import SpotObjectBriefing from './SpotObjectBriefing.vue'
import SpotObjectBoard from './SpotObjectBoard.vue'
import SpotObjectReveal from './SpotObjectReveal.vue'
import SpotObjectTerm from './SpotObjectTerm.vue'
import { draftKey, draftPrefix } from './draft'
import { scoreRows, tipTiles } from './tips'
import { isSpotObjectPayload } from './types'

const props = defineProps<GameProps>()

const emit = defineEmits<GameEmits>()

const sceneState = ref<SceneState>('preparing')
const board = useTemplateRef<InstanceType<typeof SpotObjectBoard>>('board')

const payload = computed(() => (isSpotObjectPayload(props.payload) ? props.payload : null))

const mine = computed(
  () => props.entries.find((entry) => entry.userId === props.mineUserId) ?? null,
)
const played = computed(() => mine.value !== null && mine.value.guess !== null)
const revealed = computed(() => played.value || props.closed === true)

const tiles = computed(() => tipTiles({ entries: props.entries, mineUserId: props.mineUserId }))
const rows = computed(() =>
  scoreRows({ entries: props.entries, awardRule: props.awardRule, mineUserId: props.mineUserId }),
)

const live = computed(() => props.awardRule === 'CLOSEST_ONLY')

/** Where my search is kept on this device; without a player or a term there is nothing to key by. */
const key = computed(() => {
  if (props.mineUserId === null || payload.value === null) return null

  return draftKey({ userId: props.mineUserId, term: payload.value.term, timed: live.value })
})

// Opening a round drops my stale drafts of other rounds — once the player and the round are known.
watch(
  [() => props.mineUserId, key],
  ([userId, current]) => {
    if (userId !== null && current !== null)
      sweepDrafts(deviceStorage(), draftPrefix(userId), current)
  },
  { immediate: true },
)

// The tip is in: drop the draft. Immediate, so a reload into a played round drops it too.
watch(
  [played, key],
  ([done, current]) => {
    if (done && current !== null) clearDraft(deviceStorage(), current)
  },
  { immediate: true },
)

/**
 * The colour the walk is drawn in — the player's own, so the trail on the map is recognisably
 * theirs. Neutral until an entry of one's own exists, which is the whole of the first few seconds
 * of a round.
 */
const trailColor = computed(() => mine.value?.avatar.bgColorHex ?? '#404040')

/**
 * Watched on `played`, not on `revealed`: a round closing under someone who never played reveals
 * nothing of theirs.
 */
const hasRevealedLive = useRevealedLive(played)
</script>

<template>
  <p v-if="payload === null && !props.sealed" class="text-sm text-on-surface-variant">
    Diese Runde lässt sich hier nicht anzeigen.
  </p>
  <!-- `-m-4` cancels RoundSurface's own body padding on every side, so the term band and the map
       below it run edge to edge. The reveal pays the padding back: a grid and a scoreboard want
       the card's gutter, only the two full-bleed things do not. -->
  <div v-else class="-m-4">
    <!-- The same band either way, in the only two places it can be: over the map while somebody
         searches, so the search keeps the whole card, and in the card's own flow at the reveal,
         where there is no map left to lie over. -->
    <div v-if="revealed && payload" class="flex flex-col gap-4 p-4">
      <SpotObjectTerm :term="payload.term" />
      <SpotObjectReveal
        :tiles="tiles"
        :rows="rows"
        :live="live"
        :animate="hasRevealedLive"
        :can-vote="played"
        :review="props.review"
      />
    </div>
    <template v-else>
      <div class="relative">
        <div data-test="spot-play" :inert="props.sealed || undefined">
          <SpotObjectBoard
            ref="board"
            :disabled="props.disabled || props.sealed === true"
            :sealed="props.sealed === true"
            :trail-color="trailColor"
            :draft-key="key"
            @guess="(value) => emit('guess', value)"
            @scene-state="(state) => (sceneState = state)"
          >
            <SpotObjectTerm v-if="payload" :term="payload.term" />
          </SpotObjectBoard>
        </div>
        <RevealCover
          v-if="props.sealed"
          :state="sceneState"
          :busy="props.disabled"
          @start="emit('reveal')"
          @retry="board?.retry()"
        />
      </div>

      <!-- Below the map, the way `FindPatternBoard` puts its own rules below the field: the
           explanation is for whoever wants it, and the board is for everyone. -->
      <SpotObjectBriefing
        class="p-4"
        :award-rule="props.awardRule"
        :award-points="props.awardPoints"
      />
    </template>
  </div>
</template>
