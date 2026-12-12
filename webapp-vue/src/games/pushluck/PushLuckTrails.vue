<script setup lang="ts">
/**
 * Every run of the round as a trail: one row per player, one dot per click, each dot as hot as the
 * roll was close to the risk. In phase one a gold line stands after click N.
 *
 *   Ziel: 4 Klicks
 *   Ben  ● ● ● ●┃✓
 *   Tom  ● ● 💥  ┃
 *
 * One grid for all rows, its rows a subgrid, so dot k stands in the same column in every row and
 * the gold line crosses them all. Cells fill the frame up to a cap and shrink to fit it; below
 * their floor the frame scrolls. My trail lands with the verdict, the others' with their rows in
 * the table.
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

/** Dot columns: the longest run, or N if no run reached it; one more for the end mark. */
const columns = computed(() =>
  Math.max(props.target ?? 0, ...props.rows.map((row) => row.trail.length)),
)

// Cells grow into the frame's free space up to a cap (few clicks, few players: big dots) and shrink
// to their floor before the frame scrolls (many). `min-h-0` lets the rows shrink: the grid's own
// minimum would hold them at the cap.
const grid = computed(() => ({
  gridTemplateColumns: `4.5rem repeat(${columns.value + 1}, minmax(0.375rem, 2rem))`,
  gridTemplateRows: `repeat(${Math.max(1, props.rows.length)}, minmax(1.5rem, 2.5rem))`,
}))

/** Column of click k: the name takes the first. */
const columnOf = (click: number) => String(click + 1)

/** Cool dots stay visible: a floor, then the heat. */
const opacityOf = (heat: number) => String(0.25 + 0.75 * heat)

/** Secured or reached; a burst run ends in its 💥 dot, an unreadable one in nothing. */
const ends = (row: ScoreRow) => row.clicks !== null && !row.burst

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
  <div class="absolute inset-0 flex flex-col overflow-auto">
    <p
      v-if="props.target !== null"
      data-test="goal"
      class="mb-2 text-sm text-on-surface-variant transition-opacity"
      :class="goalClass"
      :style="goalFade"
    >
      Ziel: {{ props.target }} Klicks
    </p>

    <div class="grid min-h-0 flex-1" :style="grid">
      <div
        v-for="(row, index) in props.rows"
        :key="row.userId"
        :data-test="`trail-${row.userId}`"
        class="col-span-full grid grid-cols-subgrid items-center transition-opacity"
        :class="landed(row) ? 'opacity-100' : 'opacity-0'"
        :style="{ gridRow: String(index + 1), ...fade(row) }"
      >
        <span
          data-test="name"
          class="truncate pe-1 text-sm"
          :class="row.userId === props.mineUserId ? 'font-semibold' : ''"
          >{{ row.name }}</span
        >

        <template v-for="dot in row.trail" :key="dot.click">
          <span
            v-if="dot.burst"
            data-test="dot"
            class="flex justify-center text-xs leading-none"
            :style="{ gridColumn: columnOf(dot.click) }"
            >💥</span
          >
          <span
            v-else
            data-test="dot"
            class="trail-dot mx-auto aspect-square w-[70%] rounded-full"
            :style="{ gridColumn: columnOf(dot.click), opacity: opacityOf(dot.heat) }"
          />
        </template>

        <span
          v-if="ends(row)"
          data-test="end"
          class="flex justify-center text-xs leading-none text-on-surface"
          :style="{ gridColumn: columnOf(row.trail.length + 1) }"
          >✓</span
        >
      </div>

      <span
        v-if="props.target !== null"
        data-test="goal-line"
        aria-hidden="true"
        class="trail-goal w-0.5 translate-x-1/2 justify-self-end transition-opacity"
        :class="goalClass"
        :style="{ gridColumn: columnOf(props.target), gridRow: '1 / -1', ...goalFade }"
      />
    </div>
  </div>
</template>

<style scoped>
/* Game artwork, the same in light and dark: orange reads on both grounds, and a close call is no
   error, so not red. Gold as Hochstapler's target floor. */
.trail-dot {
  background: #ea580c;
}

.trail-goal {
  background: #c9971c;
}
</style>
