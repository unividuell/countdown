<script setup lang="ts">
/**
 * Every run of the round as a trail: a head of levels, then per player their name and below it the
 * trail across the full width, one dot per click, each dot as hot as the roll was close to the
 * risk. A secured run hangs its check on the level it secured. In phase one the head runs at least
 * to N, N in gold: the run ends there anyway. A legend says what hot means.
 *
 *   1  2  3  4
 *   Ben
 *   ●  ●  ●  ●✓
 *   Tom
 *   ●  ●  ✸
 *   locker ● ● ● ● knapp
 *
 * Head and trails share one column template on one width, so level k stands in the same column
 * everywhere. Cells fill the width up to a cap and shrink to a floor; below it the frame scrolls.
 * My trail lands with the verdict, the others' with their rows in the table.
 */
import { computed } from 'vue'
import { FADE_MS, othersDelayMs } from '@/games/revealChoreography'
import { useRevealTimeline } from '@/games/revealTimeline'
import type { ScoreRow } from './scoreboard'

const props = defineProps<{
  rows: ScoreRow[]
  /** N in phase one; `null` in phase two. */
  target: number | null
  mineUserId: string | null
}>()

/** Level columns: the longest run, and at least N. */
const levels = computed(() =>
  Math.max(1, props.target ?? 0, ...props.rows.map((row) => row.trail.length)),
)

const grid = computed(() => ({
  gridTemplateColumns: `repeat(${levels.value}, minmax(0.5rem, 1fr))`,
}))

/** Every level labelled while they fit; beyond 20 only the first, every fifth and N. */
function headOf(level: number): string {
  const shown = levels.value <= 20 || level === 1 || level % 5 === 0 || level === props.target

  return shown ? String(level) : ''
}

/** Cool dots stay visible: a floor, then the heat. */
const opacityOf = (heat: number) => String(0.25 + 0.75 * heat)

/** The level a secured or reached run hangs its check on; `null` for a burst or unreadable one. */
const securedAt = (row: ScoreRow) => (row.clicks !== null && !row.burst ? row.trail.length : null)

/** Five steps from cool to hot, for the legend. */
const LEGEND = [0, 0.25, 0.5, 0.75, 1]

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
</script>

<template>
  <div class="absolute inset-0 flex flex-col gap-3 overflow-auto">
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
        <span
          v-for="dot in row.trail"
          :key="dot.click"
          class="flex justify-center"
          :style="{ gridColumn: String(dot.click) }"
        >
          <svg
            v-if="dot.burst"
            data-test="dot"
            data-burst
            viewBox="-10 -10 20 20"
            aria-hidden="true"
            class="trail-mark"
          >
            <!-- A ragged spark: rays of uneven length at uneven angles around a small core. -->
            <polygon
              class="trail-burst"
              points="1.5,-10 2.5,-3.5 6.5,-8 3.8,-1.2 10,-1.5 4.2,2.2 7.5,8 1.2,4.2 -1.5,9.5 -2.2,3.5 -8,5.5 -4.2,0.4 -9.5,-3.5 -3.2,-2.6 -5,-9 -0.8,-4"
            />
          </svg>
          <span v-else class="trail-mark relative">
            <span
              data-test="dot"
              class="trail-dot absolute inset-0 rounded-full"
              :style="{ opacity: opacityOf(dot.heat) }"
            />

            <!-- The check hangs on the secured level's dot, at its upper right. -->
            <svg
              v-if="dot.click === securedAt(row)"
              data-test="end"
              viewBox="0 0 20 20"
              aria-hidden="true"
              class="trail-check-mark absolute"
            >
              <polyline
                class="trail-check"
                points="4,10.5 8.5,15 16,5.5"
                fill="none"
                stroke-width="3"
                stroke-linecap="round"
                stroke-linejoin="round"
              />
            </svg>
          </span>
        </span>
      </div>
    </div>

    <div
      data-test="legend"
      class="mt-auto flex items-center gap-1.5 text-xs text-on-surface-variant"
    >
      <span>locker</span>
      <span
        v-for="heat in LEGEND"
        :key="heat"
        class="trail-dot size-2.5 rounded-full"
        :style="{ opacity: opacityOf(heat) }"
      />
      <span>knapp</span>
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

/* Two thirds of a dot, sitting on the dot's upper right edge. */
.trail-check-mark {
  width: 65%;
  aspect-ratio: 1;
  top: -30%;
  right: -40%;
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

.trail-goal-text {
  color: #c9971c;
}
</style>
