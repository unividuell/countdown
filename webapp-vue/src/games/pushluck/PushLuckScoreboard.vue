<script setup lang="ts">
/**
 * „Auswertung“ for Drückeberger: the shared table with one column, the highest level the run
 * cleared. Names are plain: every trail is on the frame already.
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
}>()

/** U+2014 for an unreadable outcome, as the points column says „nothing here“. */
const levelLabel = (row: ScoreRow) => String(levelOf(row) ?? '—')

const columns = computed<ScoreboardColumn<ScoreRow>[]>(() => [
  { key: 'level', label: 'Level', width: '6ch', align: 'end', numeric: true },
])
</script>

<template>
  <RevealScoreboard
    :rows="props.rows"
    :columns="columns"
    caption="Alle Läufe der Runde, nach Punkten sortiert"
    :live="props.live"
  >
    <template #cell-level="{ row }">{{ levelLabel(row) }}</template>
  </RevealScoreboard>
</template>
