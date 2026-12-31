<script setup lang="ts">
/**
 * A donut of shares: largest slice first from 12 o'clock, clockwise. Tap (or Enter/Space) a slice
 * to select it; the centre slot sits in the hole, sized to it.
 *
 *     ╭──────╮
 *    │ ╭──╮ ▓│   slice labels along the radius, see `layoutDonut`
 *    │ │  │ ▓│   centre slot: { inner } = the hole's radius in px
 *     ╰──────╯
 *
 * The first time the chart comes into view its slices fan out from 12 o'clock (`fanRotation`).
 */
import { computed, useTemplateRef } from 'vue'
import { useElementSize } from '@vueuse/core'
import { fanLabelOpacity, fanRotation, layoutDonut, type DonutSlice } from './donut'
import { useEntrance } from './useEntrance'

const props = defineProps<{
  slices: DonutSlice[]
  selected: string | null
  label: string
}>()

const emit = defineEmits<{ select: [key: string] }>()

defineSlots<{ default?(props: { inner: number }): unknown }>()

const root = useTemplateRef<HTMLElement>('root')
const { width, height } = useElementSize(root)

// A few px of air so the outer edge is not clipped by the svg.
const radius = computed(() => Math.max(Math.min(width.value, height.value) / 2 - 4, 0))
const layout = computed(() => layoutDonut(props.slices, radius.value))

// 0 = folded, 1 = in place.
const { progress: fan } = useEntrance(root, 700)
</script>

<template>
  <!-- Inert while folded: the stacked slices are not where they will be tapped. -->
  <div ref="root" class="relative size-full" :inert="fan < 1 || undefined">
    <svg class="absolute inset-0 size-full" role="group" :aria-label="label">
      <g :transform="`translate(${width / 2},${height / 2})`">
        <g
          v-for="a in layout.arcs"
          :key="a.key"
          data-test="donut-slice"
          :transform="`rotate(${fanRotation(a.startAngle, fan)})`"
        >
          <path
            :d="a.path"
            :data-selected="a.key === selected"
            :class="a.key === selected ? 'fill-chart-mark-selected' : 'fill-chart-mark'"
            class="cursor-pointer stroke-on-chart-mark outline-none focus-visible:stroke-inverse-on-surface focus-visible:stroke-2"
            tabindex="0"
            role="button"
            :aria-pressed="a.key === selected"
            :aria-label="`${a.label}: ${a.value}`"
            @click="emit('select', a.key)"
            @keydown.enter.prevent="emit('select', a.key)"
            @keydown.space.prevent="emit('select', a.key)"
          />
        </g>
        <g :opacity="fanLabelOpacity(fan)">
          <template v-for="a in layout.arcs" :key="a.key">
            <text
              v-if="a.labelAt"
              :transform="`translate(${a.labelAt.x},${a.labelAt.y}) rotate(${a.labelAt.rotate})`"
              :font-size="a.labelAt.fontSize"
              :class="a.key === selected ? 'fill-on-chart-mark-selected' : 'fill-on-chart-mark'"
              text-anchor="middle"
              dominant-baseline="central"
              font-weight="700"
              pointer-events="none"
            >
              {{ a.label }}
            </text>
          </template>
        </g>
      </g>
    </svg>

    <div
      class="pointer-events-none absolute top-1/2 left-1/2 flex -translate-x-1/2 -translate-y-1/2 items-center justify-center text-center"
      :style="{ width: `${layout.inner * 2}px`, height: `${layout.inner * 2}px` }"
    >
      <slot :inner="layout.inner" />
    </div>
  </div>
</template>
