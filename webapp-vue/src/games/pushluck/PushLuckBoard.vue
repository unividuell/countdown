<script lang="ts">
/** The roll's suspense: no result shows sooner after the tap. Provisional, tuned in the lab. */
export const MIN_ROLL_MS = 600

/** How long a live blow-out flares; the game keeps the board until it has. */
export const BLOW_MS = 1000
</script>

<script setup lang="ts">
/**
 * Playing Drückeberger: one red button with the next click's risk in it, and in phase two the
 * button that secures the clicks so far.
 *
 *   ┌──────────────────┐
 *   │      ( 7 )       │   tap = one server step; trembles until the roll shows; glows hotter per click
 *   │      ( % )       │
 *   │    [ Abgabe ]    │   phase two only: hands in the clicks so far
 *   │     Reicht mir   │
 *   └──────────────────┘
 *
 * A blow-out leaves the button burnt through, pale and blank; seen live, it first flares white three
 * times, on the short circuit's bangs.
 *
 *   tap ── skip(n) ── steps grow ──┐
 *       └── MIN_ROLL_MS ───────────┴── shown: click · blown · reached
 *
 * What counts is what `steps` holds; `shown` trails it by the suspense. A tap locks until the roll
 * shows or the request ends without a step (refused); no queue.
 */
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import type { AwardRule, StepView } from '@/api/types'
import { useSoundStage } from '@/ui/useSoundAwake'
import PushLuckBriefing from './PushLuckBriefing.vue'
import PushLuckFrame from './PushLuckFrame.vue'
import { START_LOOKAHEAD_SECONDS } from '@/ui/audio'
import { glowOf } from './glow'
import { playBlow, playClick, playLatch, playReached, playSecured } from './pushSound'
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
  /** A blow-out seen live started flashing. */
  blown: []
}>()

// Its sounds are governed by the header's sound switch, which wakes the graph while it is here.
useSoundStage()

/** How many steps are on screen. Trails `steps` while a roll is still in suspense. */
const shown = ref(props.steps.length)

const last = computed(() =>
  shown.value > 0 ? asPushLuckRoll(props.steps[shown.value - 1]?.answer) : null,
)
const blown = computed(() => last.value?.blown === true)
const reached = computed(() => last.value?.reached === true)
const ended = computed(() => blown.value || reached.value)

const risk = computed(() => shown.value * props.payload.stepPercent)
const glow = computed(() => glowOf(shown.value))

// The bangs sound START_LOOKAHEAD_SECONDS after playBlow; the flares wait as long to land on them.
// Until then the button keeps its glow; it ends pale by the animation's last frame, not by .push-dead.
const flareDelay = `${START_LOOKAHEAD_SECONDS * 1000}ms`

/** From the tap until its roll shows, or the request is refused. */
const rolling = ref(false)
/** The suspense has run out; true while nothing is rolling. */
let suspenseOver = true
let suspense: ReturnType<typeof setTimeout> | undefined

/** Set by „Abgabe“; a failed hand-in clears it. */
const securing = ref(false)

const locked = computed(
  () => props.disabled || props.submitted || rolling.value || ended.value || securing.value,
)

/** Only a blow-out seen live flares; one found on mount is just a burnt-through button. */
const flashing = ref(false)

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

  playLatch()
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

  if (blown.value) {
    flashing.value = true
    emit('blown')
    playBlow()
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

const label = computed(() => {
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
          :class="{
            'push-tremble': rolling,
            'push-dead': blown && !flashing,
            'push-flicker': flashing,
          }"
          @click="press"
        >
          <span
            aria-hidden="true"
            class="push-face push-disc absolute inset-0 rounded-full"
            :style="{ '--glow': glow, animationDelay: flareDelay }"
          />
          <!-- A blown button is blank: its number went with it. -->
          <span
            aria-hidden="true"
            class="absolute inset-0 flex items-center justify-center text-4xl font-bold text-white tabular-nums"
            :class="{ 'opacity-60': rolling, invisible: blown }"
          >
            <!-- The number sits dead centre; the sign hangs a line below it. -->
            <span class="relative">
              <span data-test="risk">{{ risk }}</span>
              <span
                data-test="percent"
                class="absolute top-full left-1/2 -translate-x-1/2 text-lg leading-none opacity-70"
                >%</span
              >
            </span>
          </span>
        </button>

        <button
          v-if="props.payload.cashOut"
          type="button"
          data-test="push-luck-secure"
          :disabled="locked || shown < 1"
          :class="{ invisible: blown }"
          class="push-secure min-h-11 cursor-pointer touch-manipulation rounded-full border px-6 py-1.5 leading-tight disabled:cursor-not-allowed disabled:opacity-40"
          @click="secure"
        >
          <span class="block text-sm font-medium">Abgabe</span>
          <span class="block text-xs">Reicht mir</span>
        </button>
      </div>

      <p v-if="blown" data-test="push-luck-blown" role="status" class="sr-only">Durchgebrannt</p>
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
/* Game artwork, not app UI: the same red in light and dark. `--glow` is glowOf(clicks). */
.push-disc {
  background: radial-gradient(circle at 35% 30%, #f87171, #dc2626 45%, #991b1b);
  filter: saturate(1) brightness(var(--glow, 1));
}

/* Burnt through: pale, what the flares fade to. Same functions as every other filter here, so
   they interpolate. Without motion there are no flares to end on it. */
.push-dead .push-face {
  filter: saturate(0.15) brightness(1.7);
}

@media (prefers-reduced-motion: reduce) {
  .push-flicker .push-face {
    filter: saturate(0.15) brightness(1.7);
  }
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
    box-shadow 60ms,
    filter 300ms;
}

button:active:not(:disabled) .push-face {
  transform: translateY(4px);
  box-shadow:
    inset 0 -6px 12px rgb(0 0 0 / 0.35),
    0 4px 0 #7f1d1d,
    0 6px 12px rgb(0 0 0 / 0.3);
}

/* Reduced motion: no tremble (the label dims instead), and no flares — the button just goes pale. */
@media (prefers-reduced-motion: no-preference) {
  .push-tremble {
    animation: push-tremble 90ms linear infinite;
  }

  .push-flicker .push-face {
    animation: push-flicker 1000ms linear forwards;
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

/* Three white flares in one second, the most WCAG 2.3.1 allows: each struck at once, like the
   bang, then back to the glow; after the last the button fades pale. Peaks at 0, 350 and 700 ms:
   pushSound's BLOW_BANGS_S. Grey first, then bright, is white; the other way round stays grey.
   Lasts BLOW_MS. */
@keyframes push-flicker {
  0%,
  35%,
  70% {
    filter: saturate(0) brightness(3.5);
  }
  18%,
  32%,
  53%,
  67% {
    filter: saturate(1) brightness(var(--glow, 1));
  }
  100% {
    filter: saturate(0.15) brightness(1.7);
  }
}
</style>
