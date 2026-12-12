<script setup lang="ts">
/**
 * „Auswertung“ for Drückeberger: the shared table with one column, how the run ended — „7 Klicks“
 * or „geplatzt bei Klick 9“. Names are plain: every trail is on the frame already.
 */
import { computed } from 'vue'
import RevealScoreboard from '@/games/RevealScoreboard.vue'
import type { ScoreboardColumn } from '@/games/scoreboardColumns'
import type { ScoreRow } from './scoreboard'

const props = defineProps<{
  rows: ScoreRow[]
  /** True while the round's rule is `CLOSEST_ONLY` — then a score can still be overtaken. */
  live: boolean
}>()

/** U+2014 for an unreadable outcome, as the points column says „nothing here“. */
function runLabel(row: ScoreRow): string {
  if (row.clicks === null) return '—'
  if (row.burst) return `geplatzt bei Klick ${row.clicks}`

  return row.clicks === 1 ? '1 Klick' : `${row.clicks} Klicks`
}

/** As wide as the widest text, one `ch` spare, but never narrower than „Lauf“ in the head. */
const columns = computed<ScoreboardColumn<ScoreRow>[]>(() => {
  const ch = Math.max(4, ...props.rows.map((row) => runLabel(row).length)) + 1

  return [{ key: 'run', label: 'Lauf', width: `calc(${ch}ch + 0.25rem)` }]
})
</script>

<template>
  <RevealScoreboard
    :rows="props.rows"
    :columns="columns"
    caption="Alle Läufe der Runde, nach Punkten sortiert"
    :live="props.live"
  >
    <template #cell-run="{ row }">{{ runLabel(row) }}</template>
  </RevealScoreboard>
</template>
