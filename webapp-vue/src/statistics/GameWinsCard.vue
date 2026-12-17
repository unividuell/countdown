<script setup lang="ts">
/**
 * "Who is good at which game": a grid, one row per game, one column per player.
 *
 *     Fry · Songblitz        5 von 6 gewonnen      head: the selected cell, else what is counted
 *                  Leel Fry Bend
 *     Augenmaß      ██   ░░  ▒▒                    one hue; stronger = larger share of
 *     Songblitz     ▒▒  [██] ░░                    that game's rounds won
 *
 * Shares, not counts: a game that comes up often would otherwise glow for everybody. Rows go by
 * name, so a game is always where it was; columns follow the roster above (`members`' order).
 * The cells grow into place, all at once.
 */
import { computed, nextTick, ref, useTemplateRef } from 'vue'
import type { GameWins, RosterMemberResponse } from '@/api/types'
import { useMarksEntrance } from '@/ui/chart/useEntrance'

const props = defineProps<{ games: GameWins[]; members: RosterMemberResponse[] }>()

const root = useTemplateRef<HTMLElement>('root')
useMarksEntrance(root, { ms: 600, span: 1 })

const rows = computed(() =>
  [...props.games].sort((a, b) => a.displayName.localeCompare(b.displayName, 'de')),
)

const winsOf = (game: GameWins, member: RosterMemberResponse) => game.wins[member.userId] ?? 0
const shareOf = (game: GameWins, member: RosterMemberResponse) =>
  winsOf(game, member) / Math.max(1, game.rounds)

/** No win stays empty; from the first one on a cell is visible: 1 of 19 -> .24, all -> 1. */
const strength = (share: number) => (share > 0 ? 0.2 + 0.8 * share : 0)

const total = computed(() => props.games.reduce((sum, g) => sum + g.rounds, 0))

// Where the grid's one tab stop sits, and whether that cell is also selected. Apart, so that
// deselecting does not lose the place: the arrows go on from there.
const picked = ref<{ game: string; user: string } | null>(null)
const selected = ref(false)

const pickedCell = computed(() => {
  const game = rows.value.find((g) => g.id === picked.value?.game)
  const member = props.members.find((m) => m.userId === picked.value?.user)
  return game && member ? { game, member } : null
})
const current = computed(() => (selected.value ? pickedCell.value : null))
const tabStop = computed(
  () => pickedCell.value ?? { game: rows.value[0], member: props.members[0] },
)

type Cell = { game: GameWins | undefined; member: RosterMemberResponse | undefined } | null
const isAt = (cell: Cell, game: GameWins, member: RosterMemberResponse) =>
  cell?.game?.id === game.id && cell.member?.userId === member.userId

function select(game: GameWins, member: RosterMemberResponse) {
  picked.value = { game: game.id, user: member.userId }
  selected.value = true
}

/** A second tap on the selected cell deselects it. */
function toggle(game: GameWins, member: RosterMemberResponse) {
  if (isAt(current.value, game, member)) selected.value = false
  else select(game, member)
}

const STEPS: Record<string, [row: number, column: number]> = {
  ArrowUp: [-1, 0],
  ArrowDown: [1, 0],
  ArrowLeft: [0, -1],
  ArrowRight: [0, 1],
}
const grid = useTemplateRef<HTMLElement>('grid')

// One tab stop for the whole grid: the arrows move the selection, and the focus with it.
async function onKeydown(e: KeyboardEvent) {
  const step = STEPS[e.key]
  const from = tabStop.value
  if (!step || !from.game || !from.member) return
  e.preventDefault() // the carousel around it would scroll

  const game = rows.value[rows.value.indexOf(from.game) + step[0]]
  const member = props.members[props.members.indexOf(from.member) + step[1]]
  if (!game || !member) return
  select(game, member)

  await nextTick()
  grid.value?.querySelector<HTMLElement>('[aria-selected="true"]')?.focus()
}
</script>

<template>
  <div
    ref="root"
    data-test="game-wins-card"
    class="round-bleed flex aspect-square flex-col gap-1.5 bg-inverse-surface px-4 pt-4 pb-[44px] text-inverse-on-surface sm:rounded-xl"
  >
    <p v-if="games.length === 0 || members.length === 0" class="m-auto text-center text-sm">
      Noch keine Runde abgeschlossen.
    </p>

    <template v-else>
      <div
        data-test="game-wins-head"
        class="flex items-baseline justify-between gap-2 whitespace-nowrap"
      >
        <template v-if="current">
          <span class="truncate font-bold">
            {{ current.member.shortName }} · {{ current.game.displayName }}
          </span>
          <span class="text-[13px]">
            {{ winsOf(current.game, current.member) }} von {{ current.game.rounds }} gewonnen
          </span>
        </template>
        <template v-else>
          <span class="truncate font-bold">Gewonnene Runden</span>
          <span class="text-[13px]">{{ total }} {{ total === 1 ? 'Runde' : 'Runden' }}</span>
        </template>
      </div>

      <!-- Rows share the height but stop at 32px: after a few rounds there are only a few. The
           labels size the tracks, so a selected one changes colour, not weight: bold would push
           every cell. -->
      <div
        ref="grid"
        role="grid"
        aria-label="Spielstärken"
        class="grid min-h-0 flex-1 content-start gap-0.5 text-xs leading-none"
        :style="{
          gridTemplateColumns: `fit-content(92px) repeat(${members.length}, minmax(0, 1fr))`,
          gridTemplateRows: `auto repeat(${rows.length}, minmax(0, 32px))`,
        }"
        @keydown="onKeydown"
      >
        <div role="row" class="contents">
          <span role="columnheader" aria-label="Spiel" />
          <span
            v-for="m in members"
            :key="m.userId"
            role="columnheader"
            data-test="game-wins-player"
            :aria-label="m.fullName"
            class="rotate-180 self-end justify-self-center pt-0.5 text-[11px] [writing-mode:vertical-rl]"
            :class="{ 'text-chart-mark-selected': m.userId === current?.member.userId }"
          >
            {{ m.shortName }}
          </span>
        </div>

        <div v-for="g in rows" :key="g.id" role="row" class="contents">
          <span
            role="rowheader"
            class="truncate self-center pr-1.5 leading-tight"
            :class="{ 'text-chart-mark-selected': g.id === current?.game.id }"
          >
            {{ g.displayName }}
          </span>
          <button
            v-for="m in members"
            :key="m.userId"
            type="button"
            role="gridcell"
            :tabindex="isAt(tabStop, g, m) ? 0 : -1"
            :aria-selected="isAt(current, g, m)"
            :aria-label="`${m.shortName}, ${g.displayName}: ${winsOf(g, m)} von ${g.rounds}`"
            class="cursor-pointer rounded-xs bg-chart-empty outline-chart-mark-selected focus-visible:outline-inverse-on-surface"
            :class="isAt(current, g, m) ? 'outline-2' : 'focus-visible:outline-2'"
            @click="toggle(g, m)"
          >
            <span
              class="block size-full scale-(--entered) rounded-xs bg-chart-mark"
              data-enter="0"
              :style="{ opacity: strength(shareOf(g, m)) }"
            />
          </button>
        </div>
      </div>
    </template>
  </div>
</template>
