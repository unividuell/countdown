<script setup lang="ts">
/**
 * "How often did each game come up": head row, donut, selected game in the hole.
 *
 *     Spielverteilung        42 Runden
 *           ╭──────╮
 *          │ Alpha │      tap a slice to see its count
 *          │19 von 42│
 *           ╰──────╯
 */
import { computed, ref } from 'vue'
import type { GameShare } from '@/api/types'
import DonutChart from '@/ui/chart/DonutChart.vue'
import { layoutDonut, type DonutSlice } from '@/ui/chart/donut'

const props = defineProps<{ shares: GameShare[] }>()

const slices = computed<DonutSlice[]>(() =>
  props.shares.map((s) => ({ key: s.id, label: s.displayName, value: s.rounds })),
)
const total = computed(() => props.shares.reduce((sum, s) => sum + s.rounds, 0))

// The donut's own order (rounds desc, ties by name) decides "largest".
const largest = computed(() => layoutDonut(slices.value, 1).arcs[0]?.key ?? null)

const picked = ref<string | null>(null)
// A pick that vanished from `shares` falls back to the largest.
const selected = computed(() =>
  slices.value.some((s) => s.key === picked.value) ? picked.value : largest.value,
)
const current = computed(() => slices.value.find((s) => s.key === selected.value) ?? null)

// Name shrinks to fit the hole: ~0.55 em per character.
const nameSize = (inner: number, name: string) =>
  Math.min(26, (inner * 1.75) / (name.length * 0.55))
</script>

<template>
  <div
    data-test="game-shares-card"
    class="round-bleed flex aspect-square flex-col gap-1.5 bg-inverse-surface px-4 pt-4 pb-[44px] text-inverse-on-surface sm:rounded-xl"
  >
    <div class="flex items-baseline justify-between gap-2 whitespace-nowrap">
      <span class="truncate font-bold">Spielverteilung</span>
      <span class="text-[13px]">{{ total }} {{ total === 1 ? 'Runde' : 'Runden' }}</span>
    </div>

    <div class="min-h-0 flex-1">
      <DonutChart
        :slices="slices"
        :selected="selected"
        label="Spielverteilung"
        @select="picked = $event"
      >
        <template #default="{ inner }">
          <div v-if="current" data-test="game-shares-centre" class="flex flex-col items-center">
            <span class="font-bold" :style="{ fontSize: `${nameSize(inner, current.label)}px` }">
              {{ current.label }}
            </span>
            <span class="text-[13px]">{{ current.value }} von {{ total }}</span>
          </div>
        </template>
      </DonutChart>
    </div>
  </div>
</template>
