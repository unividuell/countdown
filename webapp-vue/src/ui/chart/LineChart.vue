<script setup lang="ts">
/**
 * Several lines over one x axis, each with its name at its end.
 *
 *     40 ┤            ┊    ╱─● Fry 45      ends: pushed apart where they would overlap
 *     20 ┤        ___ ┊___╱──● Leel
 *      0 ┼───────╱────┊──────
 *       −60        Phase 2  −1             marker: a dashed vertical
 *
 * `progress` reveals it from the left: the lines are drawn once and uncovered by a clip, so a
 * frame only moves the clip and the ends. `selected` lines stand out; with none, all are alike.
 */
import { computed, useId, useTemplateRef } from 'vue'
import { useElementSize } from '@vueuse/core'
import { END_GAP, layoutLines, spread, valueAt, type LineSeries } from './lines'

const props = defineProps<{
  label: string
  xs: number[]
  series: LineSeries[]
  selected: string[]
  /** Names of the first and the last x. */
  xLabels: [string, string]
  marker: { x: number; label: string } | null
  /** 0 to 1: how far the lines are drawn. */
  progress: number
}>()

const root = useTemplateRef<HTMLElement>('root')
const { width, height } = useElementSize(root)
const layout = computed(() =>
  layoutLines({ xs: props.xs, series: props.series, width: width.value, height: height.value }),
)

const clipId = useId()

/** Where the drawing has got to, on the x axis. */
const headX = computed(() => {
  const first = props.xs[0] ?? 0
  return first + props.progress * ((props.xs.at(-1) ?? 0) - first)
})
/** The last x the head has passed: the value a selected line may name. */
const reached = computed(() => props.xs.findLastIndex((x) => x <= headX.value + 1e-9))

const lines = computed(() => {
  const { plot, y, paths } = layout.value
  const ys = props.series.map((s) => y(valueAt(props.xs, s.values, headX.value)))
  // 12px apart, or as close as it takes for all of them to fit.
  const gap = Math.min(12, (plot.bottom - plot.top) / Math.max(1, props.series.length - 1))
  const labelYs = spread(ys, { gap, max: plot.bottom })

  return props.series
    .map((s, i) => {
      const selected = props.selected.includes(s.key)
      return {
        ...s,
        path: paths[i]!.path,
        y: ys[i]!,
        labelY: labelYs[i]!,
        selected,
        faded: props.selected.length > 0 && !selected,
        end: selected ? `${s.label} ${s.values[reached.value] ?? 0}` : s.label,
      }
    })
    .sort((a, b) => Number(a.selected) - Number(b.selected)) // the selected ones on top
})

const endX = computed(() => layout.value.x(headX.value))

/** The marker's name stands on the side with more room. */
const markerX = computed(() => (props.marker ? layout.value.x(props.marker.x) : 0))
const markerLeft = computed(
  () => markerX.value > (layout.value.plot.left + layout.value.plot.right) / 2,
)
</script>

<template>
  <div ref="root" class="relative size-full">
    <svg
      v-if="width > 0"
      class="absolute inset-0 size-full fill-current text-[11px]"
      role="img"
      :aria-label="label"
    >
      <defs>
        <clipPath :id="clipId">
          <!-- 2px of slack: a stroke is centred on its line. -->
          <rect x="0" y="0" :width="endX + (progress === 1 ? 2 : 0)" :height="height" />
        </clipPath>
      </defs>

      <g v-for="t in layout.ticks" :key="t">
        <line
          :x1="layout.plot.left"
          :x2="layout.plot.right"
          :y1="layout.y(t)"
          :y2="layout.y(t)"
          class="stroke-current opacity-15"
        />
        <text
          :x="layout.plot.left - 6"
          :y="layout.y(t)"
          text-anchor="end"
          dominant-baseline="central"
          class="opacity-70"
        >
          {{ t }}
        </text>
      </g>
      <text :x="layout.plot.left" :y="height - 3" class="opacity-70">{{ xLabels[0] }}</text>
      <text :x="layout.plot.right" :y="height - 3" text-anchor="end" class="opacity-70">
        {{ xLabels[1] }}
      </text>

      <g v-if="marker">
        <line
          :x1="markerX"
          :x2="markerX"
          y1="0"
          :y2="layout.plot.bottom"
          stroke-dasharray="3 3"
          class="stroke-current opacity-50"
        />
        <text
          data-test="line-marker"
          :x="markerX + (markerLeft ? -5 : 5)"
          y="9"
          :text-anchor="markerLeft ? 'end' : 'start'"
          class="opacity-70"
        >
          {{ marker.label }}
        </text>
      </g>

      <g
        v-for="l in lines"
        :key="l.key"
        data-test="line"
        :data-key="l.key"
        :data-faded="l.faded"
        :style="{ '--own': l.color }"
        class="chart-own"
        :class="{ 'opacity-50': l.faded }"
      >
        <path
          :d="l.path"
          :clip-path="`url(#${clipId})`"
          fill="none"
          stroke-linejoin="round"
          :stroke-width="l.selected ? 3 : 1.75"
          class="stroke-(--chart-own)"
        />
        <line :x1="endX" :x2="endX + 9" :y1="l.y" :y2="l.labelY" class="stroke-(--chart-own)" />
        <circle :cx="endX" :cy="l.y" r="3" class="fill-(--chart-own)" />
      </g>
      <!-- Outside the line's group: a faded name stays readable. -->
      <text
        v-for="l in lines"
        :key="l.key"
        data-test="line-end"
        :x="endX + END_GAP"
        :y="l.labelY"
        dominant-baseline="central"
        :class="{ 'opacity-75': l.faded, 'font-bold': l.selected }"
      >
        {{ l.end }}
      </text>
    </svg>
  </div>
</template>
