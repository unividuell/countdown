<script setup lang="ts">
/** How Drückeberger is played. Text only — the folding lives in `ui/InfoBox`. */
defineProps<{ stepPercent: number; cashOut: boolean }>()
</script>

<template>
  <ul class="ms-4 list-disc space-y-1">
    <li>Jeder Klick erhöht das Risiko um {{ stepPercent }} %, alles zu verlieren.</li>
    <li v-if="!cashOut">Ein verdecktes Ziel beendet die Runde als Erfolg.</li>
    <li v-else>„Abgabe“ behält deine Klicks.</li>
    <li>Du hast genau einen Versuch.</li>
  </ul>
</template>
