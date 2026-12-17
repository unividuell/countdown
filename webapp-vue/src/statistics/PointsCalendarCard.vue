<script setup lang="ts">
/**
 * "How far is it, and how did it go so far": the whole run, one cell per round up to the target.
 *
 *     Punktekalender      38 von 60 Runden     head: the selected round, else the progress
 *         Mai         Jun
 *     Mo  ▒▒ ▓▓ ░░ ▒▒ [] ·  ·                  filled: finished · []: running · hollow: to come
 *     Di  ▓▓ ▒▒ ▒▒ ▓▓ ·  ·  ⚑                  ⚑: the target
 *     noch 22 Runden     Ziel Do., 24. Juni
 *
 * Phase one is one hue, stronger the more players scored; from phase two on a cell wears the colour
 * of whoever took the round. Rounds to come all look alike: that there is a phase two shows only
 * once one of its rounds is finished.
 *
 * The finished rounds come in one after the other, as they were played.
 */
import { computed, nextTick, ref, useTemplateRef } from 'vue'
import { useElementSize } from '@vueuse/core'
import IconFlag from '~icons/lucide/flag'
import type { EditionResponse, PointsHistory, RosterMemberResponse } from '@/api/types'
import { useMarksEntrance } from '@/ui/chart/useEntrance'
import { cellAt, layoutWeeks, monthColumns, weekTracks } from '@/ui/chart/weeks'
import {
  TARGET,
  calendarCells,
  headOf,
  plural,
  spoken,
  type CalendarCell as Cell,
} from './calendar'
import StatisticCard from './StatisticCard.vue'

const props = defineProps<{
  history: PointsHistory
  members: RosterMemberResponse[]
  edition: EditionResponse
  /** The running round's number, from the server. */
  currentRound: number
}>()

const root = useTemplateRef('root')
useMarksEntrance(root, { ms: 1600 })

/** From this size on a cell has room for its day. */
const DAY_FROM = 22

const cells = computed(() => calendarCells(props))

const total = computed(() => props.edition.gamesUntilRound - props.edition.gamesFromRound + 1)
const finished = computed(() =>
  Math.min(total.value, Math.max(0, props.currentRound - props.edition.gamesFromRound)),
)
const left = computed(() => total.value - finished.value)
const target = computed(() => cells.value.at(-1)!)

// --- layout

const box = useTemplateRef<HTMLElement>('box')
const { width, height } = useElementSize(box)

const pad = computed(() => cells.value[0]!.start.weekday - 1)
const weeks = computed(() => {
  const byWeek: { cell: Cell; weekday: number }[][] = []
  cells.value.forEach((cell, i) => {
    const at = pad.value + i
    ;(byWeek[Math.floor(at / 7)] ??= []).push({ cell, weekday: at % 7 })
  })
  return byWeek
})
const layout = computed(() =>
  layoutWeeks({ weeks: weeks.value.length, width: width.value, height: height.value }),
)
const months = computed(() =>
  monthColumns(
    layout.value,
    cells.value.map((c) => c.start),
    pad.value,
  ).map(({ week, index }) => ({
    // One row above Monday.
    ...cellAt(layout.value, week, -1),
    name: cells.value[index]!.start.toFormat('LLL').replace('.', ''),
  })),
)
/** Every other weekday: in small cells all seven would touch. */
const weekdays = computed(() =>
  Array.from({ length: layout.value.bands }, (_, band) =>
    ['Mo', '', 'Mi', '', 'Fr', '', 'So'].map((name, i) => ({
      name,
      row: cellAt(layout.value, band * layout.value.weeksPerBand, i).row,
    })),
  )
    .flat()
    .filter((d) => d.name !== ''),
)
const tracks = computed(() => weekTracks(layout.value))

// --- look

/** No point stays empty; from the first one on a cell is visible, as in the grid of wins. */
const strength = (cell: Cell) => (cell.share > 0 ? 0.2 + 0.8 * cell.share : 0)
/** Where the fill is strong enough that the day reads better in the card's own ground. */
const inked = (cell: Cell) => cell.winners.length > 0 || strength(cell) > 0.6

/** A finished round's place among them: the first 0, the latest 1. */
const order = (cell: Cell) =>
  Math.min(1, (cell.round - props.edition.gamesFromRound) / Math.max(1, finished.value - 1))

const LOOK: Record<Cell['kind'], string> = {
  finished: 'bg-chart-empty',
  running: 'inset-ring-2 inset-ring-inverse-on-surface font-bold',
  ahead: 'inset-ring inset-ring-inverse-on-surface/30 text-inverse-on-surface/70',
  target: 'bg-inverse-on-surface text-inverse-surface',
}

// --- selection

// Where the grid's one tab stop sits, and whether that cell is also selected. Apart, so that
// deselecting does not lose the place: the arrows go on from there.
const picked = ref<number | null>(null)
const selected = ref(false)
const current = computed(() =>
  selected.value ? (cells.value.find((c) => c.round === picked.value) ?? null) : null,
)
const tabStop = computed(
  () =>
    picked.value ?? Math.max(props.edition.gamesFromRound, Math.min(props.currentRound, TARGET)),
)

/** A second tap on the selected cell deselects it. */
function toggle(round: number) {
  selected.value = !(selected.value && picked.value === round)
  picked.value = round
}

/** A day down, a week across. */
const STEPS: Record<string, number> = { ArrowUp: -1, ArrowDown: 1, ArrowLeft: -7, ArrowRight: 7 }

async function onKeydown(e: KeyboardEvent) {
  const step = STEPS[e.key]
  if (step === undefined) return
  e.preventDefault() // the carousel around it would scroll

  const round = tabStop.value + step
  if (!cells.value.some((c) => c.round === round)) return
  picked.value = round
  selected.value = true

  await nextTick()
  box.value?.querySelector<HTMLElement>('[aria-selected="true"]')?.focus()
}

const head = computed<[title: string, detail: string]>(() =>
  current.value
    ? headOf(current.value)
    : ['Punktekalender', `${finished.value} von ${plural(total.value, 'Runde', 'Runden')}`],
)
</script>

<template>
  <StatisticCard ref="root" data-test="points-calendar-card" :title="head[0]" :detail="head[1]">
    <div ref="box" class="relative min-h-0 flex-1">
      <!-- Out of the flow: sized from the box it stands in. A row is a week, so it runs downwards. -->
      <div
        role="grid"
        aria-label="Runden bis zum Ziel"
        class="absolute inset-0 grid content-center justify-center gap-0.5 text-[11px] leading-none tabular-nums"
        :style="tracks"
        @keydown="onKeydown"
      >
        <!-- Names may be larger than their track: they take no part in sizing it. -->
        <span
          v-for="m in months"
          :key="`${m.row}/${m.column}`"
          data-test="points-calendar-month"
          aria-hidden="true"
          class="w-0 opacity-70"
          :style="{ gridArea: `${m.row} / ${m.column}` }"
          >{{ m.name }}</span
        >
        <span
          v-for="d in weekdays"
          :key="d.row"
          aria-hidden="true"
          class="flex h-0 items-center self-center opacity-70"
          :style="{ gridArea: `${d.row} / 1` }"
          >{{ d.name }}</span
        >

        <div v-for="(week, w) in weeks" :key="w" role="row" class="contents">
          <button
            v-for="{ cell, weekday } in week"
            :key="cell.round"
            type="button"
            role="gridcell"
            :data-round="cell.round"
            :data-kind="cell.kind"
            :tabindex="cell.round === tabStop ? 0 : -1"
            :aria-selected="cell === current"
            :aria-label="spoken(cell)"
            class="relative flex cursor-pointer items-center justify-center rounded-xs outline-chart-mark-selected focus-visible:outline-inverse-on-surface"
            :class="[
              LOOK[cell.kind],
              cell === current ? 'z-1 outline-2' : 'focus-visible:outline-2',
            ]"
            :style="{
              gridArea: `${cellAt(layout, w, weekday).row} / ${cellAt(layout, w, weekday).column}`,
            }"
            @click="toggle(cell.round)"
          >
            <!-- Shared rounds are shared cells: one stripe per winner. -->
            <span
              v-if="cell.winners.length > 0"
              class="absolute inset-0 flex scale-(--entered) overflow-hidden rounded-xs"
              :data-enter="order(cell)"
            >
              <span
                v-for="m in cell.winners"
                :key="m.userId"
                data-test="points-calendar-winner"
                class="chart-own flex-1 bg-(--chart-own)"
                :style="{ '--own': m.bgColorHex }"
              />
            </span>
            <span
              v-else-if="cell.share > 0"
              data-test="points-calendar-share"
              class="absolute inset-0 scale-(--entered) rounded-xs bg-chart-mark"
              :data-enter="order(cell)"
              :style="{ opacity: strength(cell) }"
            />

            <IconFlag v-if="cell.kind === 'target'" class="size-3/4 *:fill-current" />
            <span
              v-else-if="layout.cell >= DAY_FROM"
              class="relative"
              :class="{ 'text-inverse-surface': inked(cell) }"
              >{{ cell.start.day }}</span
            >
          </button>
        </div>
      </div>
    </div>

    <div
      data-test="points-calendar-foot"
      class="flex justify-between gap-2 text-[13px] whitespace-nowrap"
    >
      <span v-if="left > 0"
        >noch <b>{{ left }}</b> {{ left === 1 ? 'Runde' : 'Runden' }}</span
      >
      <span class="ml-auto"
        >Ziel <b>{{ target.start.toFormat('EEE, d. MMMM yyyy') }}</b></span
      >
    </div>
  </StatisticCard>
</template>
