<script setup lang="ts">
/**
 * Every run of the round as a trail, sitting on the board's bottom edge: per player one line across
 * the full width in their colour, no name, one dot per click, each dot as hot as the roll was close
 * to the risk, and hatched closer in the theme's ink. The last level of a run that did not burst
 * gets a ring: green where it was secured — thick for the winner, thin for the rest — gold where
 * it reached N. In phase one the head runs at least to N, N in gold: the run ends there anyway. The
 * levels run underneath; a legend at the bottom right says what hot means.
 *
 *   ●  ●  ●  ◉      Ben's colour
 *   ●  ●  ✸         Tom's colour
 *   1  2  3  4
 *        locker ● ● ● ● knapp
 *
 * Head and trails share one column template on one width, so level k stands in the same column
 * everywhere. Columns are 2rem at most and share the width below that, so a short run stays compact
 * and a long one shrinks its dots instead of scrolling. Many players grow the frame taller than the
 * board; it never scrolls. My trail lands with the verdict, the others' with their rows in the
 * table.
 */
import { computed } from 'vue'
import { FADE_MS, othersDelayMs } from '@/games/revealChoreography'
import { useRevealTimeline } from '@/games/revealTimeline'
import type { ScoreRow } from './scoreboard'
import { hatchOf } from './trail'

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

/** A column is at most 2rem wide, so a short run stays tight at the left instead of stretching. */
const grid = computed(() => ({
  gridTemplateColumns: `repeat(${levels.value}, minmax(0, 2rem))`,
}))

/** Every level labelled while they fit; beyond 20 only the first, every fifth and N. */
function headOf(level: number): string {
  const shown = levels.value <= 20 || level === 1 || level % 5 === 0 || level === props.target

  return shown ? String(level) : ''
}

/** Cool dots stay visible: a floor, then the heat. */
const opacityOf = (heat: number) => String(0.25 + 0.75 * heat)

/** The ring's look: gold where N was reached, green where secured — thick for the winner. */
function ringOf(row: ScoreRow): string {
  if (props.target !== null) return 'trail-reached'

  return (row.points ?? 0) > 0 ? 'trail-secured-winner' : 'trail-secured'
}

/** The level a secured or reached run rings; `null` for a burst or unreadable one. */
const securedAt = (row: ScoreRow) => (row.clicks !== null && !row.burst ? row.trail.length : null)

/** Five steps from cool to hot, for the legend. */
const LEGEND = [0, 0.25, 0.5, 0.75, 1]

/** The legend in my colour; grey for a viewer without a run, as `useMyColorHex`. */
const legendHex = computed(
  () => props.rows.find((row) => row.userId === props.mineUserId)?.colorHex ?? '#525252',
)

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
  <div class="flex flex-1 flex-col gap-3">
    <!-- Trails sit on the board's bottom edge, the levels under them, the legend last. -->
    <div class="mt-auto flex flex-col gap-3">
      <div
        v-for="row in props.rows"
        :key="row.userId"
        :data-test="`trail-${row.userId}`"
        class="transition-opacity"
        :class="landed(row) ? 'opacity-100' : 'opacity-0'"
        :style="fade(row)"
      >
        <!-- No name on screen: the player's colour says whose run it is; the table names them. -->
        <span data-test="name" class="sr-only">{{ row.name }}</span>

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
                class="absolute inset-0 rounded-full"
                :style="{ backgroundColor: row.colorHex, opacity: opacityOf(dot.heat) }"
              />
              <span
                data-test="hatch"
                aria-hidden="true"
                class="absolute inset-0 rounded-full"
                :style="hatchOf(dot.heat)"
              />

              <!-- A ring around the last level: gold where it reached N, green where it was secured.
                   Every other dot gets a thin outline in the theme's ink, so a pale dot in a dark
                   colour still shows on the dark board. -->
              <span
                v-if="dot.click === securedAt(row)"
                data-test="end"
                aria-hidden="true"
                class="absolute -inset-1 rounded-full"
                :class="ringOf(row)"
              />
              <span
                v-else
                data-test="outline"
                aria-hidden="true"
                class="trail-outline absolute inset-0 rounded-full"
              />
            </span>
          </span>
        </div>
      </div>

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
    </div>

    <div
      data-test="legend"
      class="flex items-center justify-end gap-1.5 text-xs text-on-surface-variant"
    >
      <span>locker</span>
      <span v-for="heat in LEGEND" :key="heat" class="relative size-2.5">
        <span
          class="absolute inset-0 rounded-full"
          :style="{ backgroundColor: legendHex, opacity: opacityOf(heat) }"
        />
        <span class="absolute inset-0 rounded-full" :style="hatchOf(heat)" />
        <span class="trail-outline absolute inset-0 rounded-full" />
      </span>
      <span>knapp</span>
    </div>
  </div>
</template>

<style scoped>
/* Dots take their player's colour. Gold as Hochstapler's target floor; red for the burst, as the
   button; the same in light and dark. */
.trail-mark {
  width: 70%;
  max-width: 1.5rem;
  aspect-ratio: 1;
}

.trail-outline {
  border: 1px solid var(--color-on-surface-variant);
}

.trail-burst {
  fill: #dc2626;
}

/* One green; only the width tells the winner from a beaten secured run. */
.trail-secured {
  border: 1.5px solid #16a34a;
}

.trail-secured-winner {
  border: 3px solid #16a34a;
}

.trail-reached {
  border: 2px solid #c9971c;
}

.trail-goal-text {
  color: #c9971c;
}
</style>
