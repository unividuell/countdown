<script setup lang="ts">
/** How Drückeberger is played. Text only — the folding lives in `ui/InfoBox`. */
defineProps<{ stepPercent: number; cashOut: boolean }>()
</script>

<template>
  <ul class="ms-4 list-disc space-y-1">
    <li>Klick 1 platzt nie, jeder weitere {{ stepPercent }} % wahrscheinlicher.</li>
    <li>Geplatzt zählt 0.</li>
    <li v-if="!cashOut">Ein verdecktes Ziel beendet die Runde als Erfolg.</li>
    <li v-else>„Sichern“ behält deine Klicks.</li>
    <li>Du hast genau einen Versuch.</li>
  </ul>
</template>
