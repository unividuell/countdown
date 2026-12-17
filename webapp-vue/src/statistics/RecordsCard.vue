<script setup lang="ts">
/**
 * "What is everybody's best in each game?": one field per game, the players below to choose from.
 *
 *     Rekorde                 11 Spiele     head: the tapped game's measure, else the player's tally
 *     Farbgespür  FRY 2,9° │ Mische …       nobody chosen: the best and who holds it
 *     ──•───────────•────● │ ──•────●       one dot per player, the best on the far right
 *     ▔▔▔▔ ▔▔▔▔ ▔▔▔▔
 *     LEEL FRY  KFKR                        chosen: their record and rank, the other dots step back
 *
 * The dots race in from the left, the values show as they arrive.
 */
import { computed, ref, useTemplateRef } from 'vue'
import type { GameRecords, RosterMemberResponse } from '@/api/types'
import { useMarksEntrance } from '@/ui/chart/useEntrance'
import PlayerLegend from './PlayerLegend.vue'
import { recordRows, type RecordRow } from './records'

const props = defineProps<{ games: GameRecords[]; members: RosterMemberResponse[] }>()

const root = useTemplateRef<HTMLElement>('root')
useMarksEntrance(root, { ms: 1400, span: 0.6 })

const rows = computed(() => recordRows(props.games, props.members))
const memberOf = computed(() => new Map(props.members.map((m) => [m.userId, m])))

const pickedPlayer = ref<string | null>(null)
const pickedGame = ref<string | null>(null)
const player = computed(() => memberOf.value.get(pickedPlayer.value ?? '') ?? null)
const game = computed(() => rows.value.find((r) => r.id === pickedGame.value) ?? null)

function togglePlayer(userId: string) {
  pickedPlayer.value = player.value?.userId === userId ? null : userId
  // The head has one line: now it is the player's.
  pickedGame.value = null
}
function toggleGame(id: string) {
  pickedGame.value = game.value?.id === id ? null : id
}

/** The field's right side: whose record or which rank, then the value. */
function shown(row: RecordRow): { lead: string; label: string; best: boolean } | null {
  if (player.value) {
    const own = row.entries.find((e) => e.userId === player.value?.userId)
    return own ? { lead: `${own.rank}.`, label: own.label, best: own.rank === 1 } : null
  }
  const holders = row.entries.filter((e) => e.rank === 1)
  const lead = holders.length > 1 ? `${holders.length}×` : memberOf.value.get(holders[0]!.userId)!
  return {
    lead: typeof lead === 'string' ? lead : lead.shortName,
    label: holders[0]!.label,
    best: false,
  }
}

/** At least five, so that a few games do not stretch over the whole card. */
const rowsPerColumn = computed(() => Math.max(5, Math.ceil(rows.value.length / 2)))

const fields = computed(() =>
  rows.value.map((row, i) => ({
    row,
    value: shown(row),
    /** Both columns start together, row by row. */
    place: (i % rowsPerColumn.value) / (rowsPerColumn.value - 1),
  })),
)

const head = computed<[title: string, detail: string]>(() => {
  if (game.value) return [game.value.name, game.value.what]
  if (player.value) {
    const own = fields.value.flatMap((f) => f.value ?? [])
    const best = own.filter((v) => v.best).length
    return [
      player.value.shortName,
      `${own.length} ${own.length === 1 ? 'Rekord' : 'Rekorde'}, ${best}× Bestwert`,
    ]
  }
  return ['Rekorde', `${rows.value.length} ${rows.value.length === 1 ? 'Spiel' : 'Spiele'}`]
})
</script>

<template>
  <div
    ref="root"
    data-test="records-card"
    class="round-bleed flex aspect-square flex-col gap-1.5 bg-inverse-surface px-4 pt-4 pb-[44px] text-inverse-on-surface sm:rounded-xl"
  >
    <p v-if="rows.length === 0" class="m-auto text-center text-sm">Noch kein Rekord aufgestellt.</p>

    <template v-else>
      <div
        data-test="records-head"
        class="flex items-baseline justify-between gap-2 whitespace-nowrap"
      >
        <span class="truncate font-bold">{{ head[0] }}</span>
        <span class="text-[13px] tabular-nums">{{ head[1] }}</span>
      </div>

      <!-- Down the first column, then the second: by name. -->
      <div
        class="grid min-h-0 flex-1 grid-flow-col grid-cols-2 gap-x-3.5 text-xs leading-none whitespace-nowrap"
        :style="{
          gridTemplateRows: `repeat(${rowsPerColumn}, minmax(0, 1fr))`,
        }"
      >
        <button
          v-for="{ row, value, place } in fields"
          :key="row.id"
          type="button"
          :data-test="`record-${row.id}`"
          :aria-pressed="game?.id === row.id"
          class="flex min-w-0 cursor-pointer flex-col justify-center gap-0.5 rounded-xs"
          :class="{ 'text-chart-mark-selected': game?.id === row.id }"
          @click="toggleGame(row.id)"
        >
          <span class="flex w-full items-center gap-1" :class="{ 'opacity-60': value === null }">
            <span class="truncate leading-tight">{{ row.name }}</span>
            <span
              v-if="value"
              :data-enter="place"
              class="ml-auto opacity-[calc(0.7*var(--entered))]"
              >{{ value.lead }}</span
            >
            <span
              data-test="record-value"
              :data-enter="place"
              class="font-bold tabular-nums opacity-(--entered)"
              :class="
                value === null
                  ? 'ml-auto'
                  : { 'rounded-xs bg-chart-mark px-1 text-on-chart-mark': value.best }
              "
              >{{ value?.label ?? '–' }}</span
            >
          </span>

          <span class="relative mx-1 block h-2 self-stretch" aria-hidden="true">
            <span class="absolute inset-x-[-4px] top-[3.5px] h-px bg-chart-empty" />
            <span
              v-for="e in row.entries"
              :key="e.userId"
              data-test="record-dot"
              :data-enter="place"
              class="absolute top-0 left-[calc(var(--entered)*var(--closeness))]"
              :class="{ 'z-1': e.userId === player?.userId }"
              :style="{ '--closeness': `${e.closeness * 100}%` }"
            >
              <span
                class="chart-own -ml-1 block size-2 rounded-full bg-(--chart-own) ring-1 ring-inverse-surface"
                :class="{ 'opacity-25': player && e.userId !== player.userId }"
                :style="{ '--own': memberOf.get(e.userId)!.bgColorHex }"
              />
            </span>
          </span>
        </button>
      </div>

      <PlayerLegend
        data-test="records-legend"
        :members="members"
        :selected="player ? [player.userId] : []"
        @toggle="togglePlayer"
      />
    </template>
  </div>
</template>
