<script setup lang="ts">
/**
 * Every run of the round as a trail: a head of levels, then per player their name and below it the
 * trail across the full width, one dot per click, each dot as hot as the roll was close to the
 * risk. In phase one a gold mark stands after level N. A legend says what hot means.
 *
 *   Ziel: 4 Klicks
 *   1  2  3  4  5
 *   Ben
 *   ●  ●  ●  ●┃ ✓
 *   Tom
 *   ●  ●  ✸   ┃
 *   knapp ● ● ● ● locker
 *
 * Head and trails share one column template on one width, so level k stands in the same column
 * everywhere. Cells fill the width up to a cap and shrink to a floor; below it the frame scrolls.
 * My trail lands with the verdict, the others' with their rows in the table.
 */
import { computed } from 'vue'
import { CELL_STAGGER_MS, FADE_MS, othersDelayMs } from '@/games/revealChoreography'
import { useRevealTimeline } from '@/games/revealTimeline'
import type { ScoreRow } from './scoreboard'

const props = defineProps<{
  rows: ScoreRow[]
  /** N in phase one; `null` in phase two. */
  target: number | null
  mineUserId: string | null
}>()

/** Level columns: the longest run, or N if no run reached it; one more for the end mark. */
const levels = computed(() =>
  Math.max(props.target ?? 0, ...props.rows.map((row) => row.trail.length)),
)

const grid = computed(() => ({
  gridTemplateColumns: `repeat(${levels.value + 1}, minmax(0.5rem, 1fr))`,
}))

/** Every level labelled while they fit; beyond 20 only the first and every fifth. */
function headOf(level: number): string {
  return levels.value <= 20 || level === 1 || level % 5 === 0 ? String(level) : ''
}

/** Cool dots stay visible: a floor, then the heat. */
const opacityOf = (heat: number) => String(0.25 + 0.75 * heat)

/** Secured or reached; a burst run ends in its burst mark, an unreadable one in nothing. */
const ends = (row: ScoreRow) => row.clicks !== null && !row.burst

/** Five steps from hot to cool, for the legend. */
const LEGEND = [1, 0.75, 0.5, 0.25, 0]

const timeline = useRevealTimeline()
const verdictReached = timeline.reached('verdict')
const othersReached = timeline.reached('others')

function landed(row: ScoreRow): boolean {
  return row.tick === 0 ? verdictReached.value : othersReached.value
}

/** Each trail rides with its row's first cell. */
function fade(row: ScoreRow) {
  const delayMs = row.tick === 0 ? 0 : othersDelayMs(row.tick, 0, props.rows.length)

  return { transitionDuration: `${FADE_MS}ms`, transitionDelay: `${delayMs}ms` }
}

/** The target judges: it shows with the verdict, like a head's fact. */
const goalClass = computed(() => (verdictReached.value ? 'opacity-100' : 'opacity-0'))
const goalFade = { transitionDuration: `${FADE_MS}ms`, transitionDelay: `${CELL_STAGGER_MS}ms` }
</script>

<template>
  <div class="absolute inset-0 flex flex-col gap-3 overflow-auto">
    <p
      v-if="props.target !== null"
      data-test="goal"
      class="text-sm text-on-surface-variant transition-opacity"
      :class="goalClass"
      :style="goalFade"
    >
      Ziel: {{ props.target }} Klicks
    </p>

    <div
      data-test="head"
      class="grid text-center text-xs text-on-surface-variant tabular-nums"
      :style="grid"
    >
      <span
        v-for="level in levels"
        :key="level"
        data-test="level"
        :class="{ 'trail-goal-text font-semibold': level === props.target }"
        >{{ headOf(level) }}</span
      >
    </div>

    <div
      v-for="row in props.rows"
      :key="row.userId"
      :data-test="`trail-${row.userId}`"
      class="flex flex-col gap-1 transition-opacity"
      :class="landed(row) ? 'opacity-100' : 'opacity-0'"
      :style="fade(row)"
    >
      <span data-test="name" class="truncate text-sm text-on-surface">{{ row.name }}</span>

      <div class="grid items-center" :style="grid">
        <template v-for="dot in row.trail" :key="dot.click">
          <svg
            v-if="dot.burst"
            data-test="dot"
            data-burst
            viewBox="-10 -10 20 20"
            aria-hidden="true"
            class="trail-mark mx-auto"
            :style="{ gridColumn: String(dot.click) }"
          >
            <!-- An eight-point spark: long and short rays around a small core. -->
            <polygon
              class="trail-burst"
              points="0,-10 2,-3.5 7,-7 3.5,-1.5 10,0 3.5,1.5 7,7 2,3.5 0,10 -2,3.5 -7,7 -3.5,1.5 -10,0 -3.5,-1.5 -7,-7 -2,-3.5"
            />
          </svg>
          <span
            v-else
            data-test="dot"
            class="trail-dot trail-mark mx-auto rounded-full"
            :style="{ gridColumn: String(dot.click), opacity: opacityOf(dot.heat) }"
          />
        </template>

        <svg
          v-if="ends(row)"
          data-test="end"
          viewBox="0 0 20 20"
          aria-hidden="true"
          class="trail-mark mx-auto"
          :style="{ gridColumn: String(row.trail.length + 1) }"
        >
          <polyline
            class="trail-check"
            points="4,10.5 8.5,15 16,5.5"
            fill="none"
            stroke-width="2.5"
            stroke-linecap="round"
            stroke-linejoin="round"
          />
        </svg>

        <span
          v-if="props.target !== null"
          data-test="goal-line"
          aria-hidden="true"
          class="trail-goal h-full w-0.5 translate-x-1/2 justify-self-end transition-opacity"
          :class="goalClass"
          :style="{ gridColumn: String(props.target), gridRow: '1', ...goalFade }"
        />
      </div>
    </div>

    <div
      data-test="legend"
      class="mt-auto flex items-center gap-1.5 text-xs text-on-surface-variant"
    >
      <span>knapp</span>
      <span
        v-for="heat in LEGEND"
        :key="heat"
        class="trail-dot size-2.5 rounded-full"
        :style="{ opacity: opacityOf(heat) }"
      />
      <span>locker</span>
    </div>
  </div>
</template>

<style scoped>
/* Game artwork, the same in light and dark: orange reads on both grounds, and a close call is no
   error, so not red. Gold as Hochstapler's target floor; red for the burst, as the button. */
.trail-mark {
  width: 70%;
  max-width: 1.5rem;
  aspect-ratio: 1;
}

.trail-dot {
  background: #ea580c;
}

.trail-burst {
  fill: #dc2626;
}

.trail-check {
  stroke: #16a34a;
}

.trail-goal {
  background: #c9971c;
}

.trail-goal-text {
  color: #c9971c;
}
</style>
