<script setup lang="ts">
/**
 * Renders the round the page already fetched. The card holds no state of its own — what it shows
 * follows entirely from the `round`/`stage`/`busy`/`notice` props and the `reveal`/`submit`
 * callbacks the page hands down from its single `useRound` call (see
 * `src/pages/c/[slug]/index.vue` for why the page, not this card, owns that call).
 */
import { computed } from 'vue'
import type { Component } from 'vue'
import type { RoundAssets } from '@/api/assets'
import type { RoundResponse } from '@/api/types'
import type { RoundReview } from '@/rounds/review'
import type { RoundStage } from '@/rounds/useRound'
import type { GameEntry } from '@/games/GameEntry'
import { gameComponents } from '@/games/registry'
import GameHeader from '@/ui/GameHeader.vue'
import RoundSurface from '@/ui/RoundSurface.vue'
import RoundRamp from '@/ui/ramp/RoundRamp.vue'
import type { RampScene } from '@/ui/ramp/posterText'
import type { PlayClock } from '@/ui/playClock'

const props = withDefaults(
  defineProps<{
    round: RoundResponse | null
    /** `undefined` while the round has nothing to address — no game row behind it yet. */
    assets?: RoundAssets | undefined
    /**
     * Casting a ballot on somebody else's play. Required, unlike `assets`: only games that open a
     * review render anything for it, but every caller supplies it regardless — an optional prop
     * here is exactly what let a caller forget it and ship a control that throws on click.
     */
    review: RoundReview
    /**
     * The round is over: the reveal face, no clock, no action, and handed on to the game itself —
     * a game without a round secret has nothing else to switch on. One prop with four effects at
     * one place — a second card would be a second place for „the same reveal UI“ to drift.
     */
    closed?: boolean
    /** Which face a running round calls for. A closed round has none. */
    stage?: RoundStage | undefined
    busy?: boolean
    notice?: string | null
    reveal?: (() => Promise<void>) | undefined
    submit?: ((guess: unknown) => Promise<void>) | undefined
    skip?: ((fromStage: number, input?: unknown) => Promise<void>) | undefined
    giveUp?: (() => Promise<void>) | undefined
  }>(),
  {
    assets: undefined,
    closed: false,
    busy: false,
    notice: null,
    stage: undefined,
    reveal: undefined,
    submit: undefined,
    skip: undefined,
    giveUp: undefined,
  },
)

const emit = defineEmits<{ guessed: [] }>()

/** `null` for a game the server announced that this build has no renderer for — an operational
 * state (a build lagging the content), not a player error. */
const component = computed<Component | null>(() => {
  const id = props.round?.game?.id
  return id === undefined ? null : (gameComponents[id] ?? null)
})

/**
 * Mine first, then everyone else's — the order the reading wheel expects. My steps are cut down to
 * their inputs like everyone's: an entry never carries answers, those travel as `steps` below. A
 * server from before steps sends none.
 */
const entries = computed<GameEntry[]>(() => {
  const me = props.round?.me ?? null
  const others = props.round?.others ?? []
  return me ? [{ ...me, steps: (me.steps ?? []).map((step) => step.input) }, ...others] : others
})

/** A closed round is done by definition — there is no stage left to derive it from. */
const face = computed<RoundStage>(() => (props.closed ? 'done' : (props.stage ?? 'no-game')))
/** The band's clock, silenced for a closed round: its countdown would read 00:00:00 forever. */
const endsAt = computed<string | null>(() =>
  props.closed ? null : (props.round?.round?.end ?? null),
)
const disabled = computed(() => props.closed || props.busy || face.value === 'done')
/**
 * What the band's board shows: a timed play that has not been answered yet. `closed` is asked
 * separately from `guessedAt` — the history is full of rows nobody ever guessed on, and without it
 * their clock would run forever.
 */
const play = computed<PlayClock | null>(() => {
  const me = props.round?.me
  if (props.closed || me == null || me.guessedAt !== null) return null
  return props.round?.game?.scoresOnDuration === true
    ? { phase: 'running', since: me.revealedAt }
    : null
})

/**
 * The poster stands only before a round the player may still play and has not begun: a running
 * timed play is a reload mid-run, and a poster there would hide the clock. Round `0` is a round,
 * hence `== null`.
 */
const rampScene = computed<RampScene | null>(() => {
  const number = props.round?.round?.number
  const game = props.round?.game?.displayName
  const standing = face.value === 'sealed' || face.value === 'playing'
  if (props.closed || component.value === null || !standing || play.value !== null) return null
  if (number == null || game == null) return null

  const phaseTwo = props.round?.awardRule === 'CLOSEST_ONLY'
  return {
    game,
    roundNumber: number,
    phaseTwo,
    points: phaseTwo ? (props.round?.awardPoints ?? null) : null,
  }
})

async function onReveal(): Promise<void> {
  await props.reveal?.()
}

/**
 * `submit` never rejects — a failed or raced attempt lands in `notice` instead (see `useRound`'s
 * `run`) — so whether the guess actually went through is read off `notice` staying `null` after
 * the await, not off a resolved promise.
 */
async function onGuess(value: unknown): Promise<void> {
  if (props.submit === undefined) return
  await props.submit(value)
  if (props.notice === null) emit('guessed')
}

function onSkip(fromStage: number, input?: unknown): void {
  void props.skip?.(fromStage, input)
}

/** Giving up spends the guess and re-scores the round, so it ends in `guessed` like a guess does. */
async function onGiveUp(): Promise<void> {
  if (props.giveUp === undefined) return
  await props.giveUp()
  if (props.notice === null) emit('guessed')
}
</script>

<template>
  <!-- Anchored under its round number, so a link into one round of the history lands on that
       round rather than on the top of the community page. -->
  <!-- No id at all without a round number, rather than a shared 'round-0': two null cards on one
       page would otherwise collide. `isolate`: the cover's and a board's z-indices stack inside the
       card, never against the page — the members' fly-in passes over the card, not under its glass. -->
  <div
    :id="round?.round?.number ? `round-${round.round.number}` : undefined"
    data-test="round-card"
    class="isolate"
  >
    <!-- Above the surface, not inside it: the notice is about the attempt that just failed, not
         about the round on the board, and inside the frame it would push the board down. -->
    <p v-if="notice" data-test="round-notice" class="mb-4 text-sm text-warning">{{ notice }}</p>

    <RoundRamp :scene="rampScene">
      <RoundSurface>
        <!-- The band belongs to the card, not to any one face: every face below is the same round of
           the same game for the same stretch of time, and a band per face would be four places for
           that to disagree. It also means each face says the game's name exactly zero times.
           A closed round loses the clock, not the band: which round and which game stays exactly
           where the running round puts it. -->
        <template #header>
          <GameHeader
            :round-number="round?.round?.number ?? null"
            :title="round?.game?.displayName ?? null"
            :ends-at="endsAt"
            :play="play"
            :phase-two="round?.awardRule === 'CLOSEST_ONLY'"
          />
        </template>

        <!-- A sealed round for a game this build cannot render is just as unrenderable as a playing
           one. -->
        <p
          v-if="component === null"
          data-test="round-unrenderable"
          class="text-sm text-on-surface-variant"
        >
          In dieser Version gibt es dafür noch keine Ansicht.
        </p>

        <!--
        Keyed on the round's own number: a 409 on `submit`/`reveal` sends `useRound` back to
        `reload()`, which can land a *different* round in place (the day boundary passed underneath
        the click) without this `RoundCard` ever unmounting. Without the key the component instance
        would survive that change carrying the previous round's local state — a half-turned wheel
        angle, in `guess-hue`'s case — the same reasoning the lab applies keyed on `round.seed`.
      -->
        <component
          :is="component"
          v-else-if="face === 'sealed' || face === 'playing' || face === 'done'"
          :key="round?.round?.number"
          :sealed="face === 'sealed'"
          :scene="round?.scene ?? null"
          :payload="round?.payload"
          :outcome="round?.me?.outcome ?? null"
          :my-guess="round?.me?.guess ?? null"
          :solution="round?.solution"
          :entries="entries"
          :mine-user-id="round?.me?.userId ?? null"
          :award-rule="round?.awardRule ?? null"
          :award-points="round?.awardPoints ?? null"
          :disabled="disabled"
          :stage="round?.me?.stage ?? 0"
          :steps="round?.me?.steps ?? []"
          :assets="assets"
          :closed="props.closed"
          :review="props.review"
          @reveal="onReveal"
          @guess="onGuess"
          @skip="onSkip"
          @give-up="onGiveUp"
        />
      </RoundSurface>
    </RoundRamp>
  </div>
</template>
