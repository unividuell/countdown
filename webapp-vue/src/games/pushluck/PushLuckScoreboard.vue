<script setup lang="ts">
/**
 * „Auswertung“ for `push-luck`: the shared table with one column, the level the run kept — a
 * dash for a blown one. In phase one the head names the target over it: „Ziel 6“. Names are
 * plain: every trail is on the frame already.
 */
import { computed } from 'vue'
import RevealScoreboard from '@/games/RevealScoreboard.vue'
import type { ScoreboardColumn } from '@/games/scoreboardColumns'
import { levelOf } from './scoreboard'
import type { ScoreRow } from './scoreboard'

const props = defineProps<{
  rows: ScoreRow[]
  /** True while the round's rule is `CLOSEST_ONLY` — then a score can still be overtaken. */
  live: boolean
  /** N in phase one; `null` in phase two. */
  target: number | null
}>()

/** U+2014 for an unreadable outcome, as the points column says „nothing here“. */
const levelLabel = (row: ScoreRow) => String(levelOf(row) ?? '—')

const columns = computed<ScoreboardColumn<ScoreRow>[]>(() => [
  {
    key: 'level',
    label: 'Level',
    width: '6ch',
    align: 'end',
    numeric: true,
    ...(props.target === null ? {} : { fact: 'Ziel' }),
  },
])

/** Like `stack-floor`'s head value: the solution row's ground, right-aligned like the column. */
const FACT = 'block bg-surface-container-highest px-0.5 text-end text-on-surface tabular-nums'
</script>

<template>
  <RevealScoreboard
    :rows="props.rows"
    :columns="columns"
    caption="Alle Läufe der Runde, nach Punkten sortiert"
    :live="props.live"
  >
    <template v-if="props.target !== null" #fact-level>
      <span data-test="push-luck-target" :class="FACT">{{ props.target }}</span>
    </template>

    <template #cell-level="{ row }">{{ levelLabel(row) }}</template>
  </RevealScoreboard>
</template>
