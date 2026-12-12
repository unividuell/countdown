<script lang="ts">
/** The roll's suspense: no result shows sooner after the tap. Provisional, tuned in the lab. */
export const MIN_ROLL_MS = 600

/** How long a live burst's pieces fly; the game keeps the board until they have. */
export const SHATTER_MS = 650
</script>

<script setup lang="ts">
/**
 * Playing Drückeberger: one red button with the next click's risk in it, and in phase two the
 * button that secures the clicks so far.
 *
 *   ┌──────────────────┐
 *   │      ( 7 % )     │   tap = one server step; trembles until the roll shows
 *   │   [ 7 sichern ]  │   phase two only
 *   └──────────────────┘
 *
 *   tap ── skip(n) ── steps grow ──┐
 *       └── MIN_ROLL_MS ───────────┴── shown: click · burst · reached
 *
 * What counts is what `steps` holds; `shown` trails it by the suspense. A tap locks until the roll
 * shows or the request ends without a step (refused); no queue.
 */
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import type { AwardRule, StepView } from '@/api/types'
import { useSoundStage } from '@/ui/useSoundAwake'
import PushLuckBriefing from './PushLuckBriefing.vue'
import PushLuckFrame from './PushLuckFrame.vue'
import { playBurst, playClick, playReached, playSecured } from './pushSound'
import { asPushLuckRoll } from './types'
import type { PushLuckPayload } from './types'

const props = defineProps<{
  payload: PushLuckPayload
  /** My clicks so far, each with the server's roll. */
  steps: StepView[]
  disabled: boolean
  /** A guess of this viewer's is already in: the board takes no more taps. */
  submitted: boolean
  awardRule: AwardRule | null
  awardPoints: number | null
}>()

const emit = defineEmits<{
  skip: [stage: number]
  guess: [value: Record<string, never>]
  /** A burst seen live started flying apart. */
  shatter: []
}>()

// Its sounds are governed by the header's sound switch, which wakes the graph while it is here.
useSoundStage()

/** How many steps are on screen. Trails `steps` while a roll is still in suspense. */
const shown = ref(props.steps.length)

const last = computed(() =>
  shown.value > 0 ? asPushLuckRoll(props.steps[shown.value - 1]?.answer) : null,
)
const burst = computed(() => last.value?.burst === true)
const reached = computed(() => last.value?.reached === true)
const ended = computed(() => burst.value || reached.value)

const risk = computed(() => shown.value * props.payload.stepPercent)

/** From the tap until its roll shows, or the request is refused. */
const rolling = ref(false)
/** The suspense has run out; true while nothing is rolling. */
let suspenseOver = true
let suspense: ReturnType<typeof setTimeout> | undefined

/** Set by „sichern“; a failed hand-in clears it. */
const securing = ref(false)

const locked = computed(
  () => props.disabled || props.submitted || rolling.value || ended.value || securing.value,
)

/** Only a burst seen live flies apart; one found on mount rests cracked. */
const shattering = ref(false)

// One automatic hand-in per mount: after a failed one the player retries by hand, never a loop.
let autoSent = false

function autoSubmit(): void {
  if (autoSent || props.submitted) return

  // Still busy with the click (a slow answer): its end would read as a failed hand-in. Sent when
  // `disabled` falls instead.
  if (props.disabled) return

  autoSent = true
  emit('guess', {})
}

/** The ended run's hand-in came back without a guess: offer to send it again. */
const sendFailed = ref(false)
const resendShown = computed(() => sendFailed.value && !props.disabled && !props.submitted)

function resend(): void {
  sendFailed.value = false
  emit('guess', {})
}

if (ended.value) autoSubmit()

onBeforeUnmount(() => clearTimeout(suspense))

function press(): void {
  if (locked.value) return

  rolling.value = true
  suspenseOver = false
  suspense = setTimeout(() => {
    suspenseOver = true
    settle()
  }, MIN_ROLL_MS)

  emit('skip', props.steps.length)
}

/** The roll shows once both the answer and the suspense are in. */
function settle(): void {
  if (!suspenseOver || props.steps.length <= shown.value) return

  shown.value = props.steps.length
  rolling.value = false

  if (burst.value) {
    shattering.value = true
    emit('shatter')
    playBurst()
  } else if (reached.value) {
    playReached()
  } else {
    playClick()
  }

  if (ended.value) autoSubmit()
}

watch(() => props.steps.length, settle)

// A busy round trip that brought no step was refused: the button is free again.
watch(
  () => props.disabled,
  (now, before) => {
    if (!before || now) return

    if (rolling.value && props.steps.length === shown.value) {
      clearTimeout(suspense)
      suspenseOver = true
      rolling.value = false
    }
    if (!props.submitted) securing.value = false

    // An ended run: a hand-in already out came back without a guess, else the held one goes now.
    if (!ended.value || props.submitted) return
    if (autoSent) sendFailed.value = true
    else autoSubmit()
  },
)

function secure(): void {
  if (locked.value || shown.value < 1) return

  securing.value = true
  playSecured()
  emit('guess', {})
}

/** For the stylesheet's `v-bind`. */
const shatterDuration = `${SHATTER_MS}ms`

/** Radial cracks, in degrees clockwise from 3 o'clock: uneven, so the pieces differ. */
const CRACKS_DEG = [0, 52, 98, 148, 197, 243, 292, 334]
/** Half a crack's width, in degrees: the gap between two pieces at rest. */
const GAP_DEG = 1
/** Polygon corners lie outside the disc (radius 50 %), so each wedge keeps its round edge. */
const REACH = 75
/** How far a piece flies, in % of the button. */
const FLY = 70

function corner(deg: number): string {
  const rad = (deg * Math.PI) / 180

  return `${(50 + REACH * Math.cos(rad)).toFixed(1)}% ${(50 + REACH * Math.sin(rad)).toFixed(1)}%`
}

/** One wedge per pair of cracks: its clip, and where it flies. */
const SHARDS = CRACKS_DEG.map((from, i) => {
  const next = CRACKS_DEG[(i + 1) % CRACKS_DEG.length]!
  const to = next > from ? next : next + 360
  const a = from + GAP_DEG
  const b = to - GAP_DEG
  const mid = (a + b) / 2
  const rad = (mid * Math.PI) / 180

  return {
    clipPath: `polygon(50% 50%, ${corner(a)}, ${corner(mid)}, ${corner(b)})`,
    '--dx': `${(FLY * Math.cos(rad)).toFixed(1)}%`,
    '--dy': `${(FLY * Math.sin(rad)).toFixed(1)}%`,
    '--rot': `${(i % 2 === 0 ? 1 : -1) * (30 + 15 * (i % 3))}deg`,
  }
})

const label = computed(() => {
  if (burst.value) return 'Geplatzt'
  if (reached.value) return 'Ziel erreicht'

  return `Drücken, ${risk.value} % Risiko`
})
</script>

<template>
  <div data-test="push-luck-board" class="flex flex-col gap-6">
    <PushLuckFrame>
      <div class="absolute inset-0 flex flex-col items-center justify-center gap-12">
        <button
          type="button"
          data-test="push-luck-button"
          :aria-label="label"
          :disabled="locked"
          class="relative aspect-square w-[56%] cursor-pointer touch-manipulation select-none disabled:cursor-not-allowed"
          :class="{ 'push-tremble': rolling }"
          @click="press"
        >
          <template v-if="burst">
            <span
              v-for="(shard, i) in SHARDS"
              :key="i"
              data-test="push-luck-shard"
              aria-hidden="true"
              class="push-disc absolute inset-0 rounded-full"
              :class="{ 'push-shard-fly': shattering }"
              :style="shard"
            />
          </template>
          <template v-else>
            <span aria-hidden="true" class="push-face push-disc absolute inset-0 rounded-full" />
            <span
              aria-hidden="true"
              class="absolute inset-0 flex items-center justify-center text-4xl font-bold text-white tabular-nums"
              :class="{ 'opacity-60': rolling }"
            >
              {{ risk }} %
            </span>
          </template>
        </button>

        <button
          v-if="props.payload.cashOut"
          type="button"
          data-test="push-luck-secure"
          :disabled="locked || shown < 1"
          class="push-secure h-11 cursor-pointer touch-manipulation rounded-full border px-6 text-sm font-medium disabled:cursor-not-allowed disabled:opacity-40"
          @click="secure"
        >
          {{ shown }} sichern
        </button>
      </div>
    </PushLuckFrame>

    <button
      v-if="resendShown"
      type="button"
      data-test="push-luck-resend"
      class="h-11 cursor-pointer self-center rounded-md bg-inverse-surface px-6 text-sm font-medium text-inverse-on-surface"
      @click="resend"
    >
      Erneut senden
    </button>

    <PushLuckBriefing
      :award-rule="props.awardRule"
      :award-points="props.awardPoints"
      :step-percent="props.payload.stepPercent"
      :cash-out="props.payload.cashOut"
    />
  </div>
</template>

<style scoped>
/* Game artwork, not app UI: the same red in light and dark. */
.push-disc {
  background: radial-gradient(circle at 35% 30%, #f87171, #dc2626 45%, #991b1b);
}

/* Securing is the safe way out: a light green, the same in light and dark like the button. */
.push-secure {
  border-color: #86efac;
  background: #dcfce7;
  color: #14532d;
}

/* Depth: a rim below the face that a press pushes it into. */
.push-face {
  box-shadow:
    inset 0 -6px 12px rgb(0 0 0 / 0.35),
    0 8px 0 #7f1d1d,
    0 12px 20px rgb(0 0 0 / 0.3);
  transition:
    transform 60ms,
    box-shadow 60ms;
}

button:active:not(:disabled) .push-face {
  transform: translateY(4px);
  box-shadow:
    inset 0 -6px 12px rgb(0 0 0 / 0.35),
    0 4px 0 #7f1d1d,
    0 6px 12px rgb(0 0 0 / 0.3);
}

/* Reduced motion: no tremble (the label dims instead), and the pieces rest cracked in place. */
@media (prefers-reduced-motion: no-preference) {
  .push-tremble {
    animation: push-tremble 90ms linear infinite;
  }

  .push-shard-fly {
    animation: push-shard-fly v-bind(shatterDuration) cubic-bezier(0.2, 0.7, 0.3, 1) forwards;
  }
}

@keyframes push-tremble {
  25% {
    transform: translate(1.5px, -1px) rotate(0.6deg);
  }
  50% {
    transform: translate(-1px, 1.5px);
  }
  75% {
    transform: translate(-1.5px, -0.5px) rotate(-0.6deg);
  }
}

@keyframes push-shard-fly {
  to {
    transform: translate(var(--dx), var(--dy)) rotate(var(--rot));
    opacity: 0;
  }
}
</style>
