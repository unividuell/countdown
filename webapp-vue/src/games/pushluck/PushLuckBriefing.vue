<script setup lang="ts">
/** What the player needs beside the button: how it is played, and what the round pays. */
import AwardBox from '@/ui/AwardBox.vue'
import InfoBox from '@/ui/InfoBox.vue'
import type { AwardRule } from '@/api/types'
import PushLuckRules from './PushLuckRules.vue'

const props = defineProps<{
  awardRule: AwardRule | null
  awardPoints: number | null
  stepPercent: number
  cashOut: boolean
}>()
</script>

<template>
  <div class="flex flex-col gap-3">
    <InfoBox storage-key="push-luck">
      <template #abstract>Drück den roten Knopf. Jeder Klick kann der letzte sein.</template>
      <PushLuckRules :step-percent="props.stepPercent" :cash-out="props.cashOut" />
    </InfoBox>
    <AwardBox
      v-if="props.awardRule !== null && props.awardPoints !== null"
      :award-rule="props.awardRule"
      :award-points="props.awardPoints"
      game-id="push-luck"
    >
      <template #qualifies>Erreiche das verdeckte Ziel.</template>
      <template #closest>Die meisten gesicherten Klicks.</template>
    </AwardBox>
  </div>
</template>
