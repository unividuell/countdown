<script setup lang="ts">
/** A stored tag, flat and small, webs left open as in the stencil. It lies on a card. */
import { computed } from 'vue'
import type { TagDrawing } from '@/api/types'
import { GROOVE, WEB } from './field'

const props = defineProps<{ drawing: TagDrawing }>()

/** 4 px per mm: the widest tag still fits a phone. */
const PX = 4

/** SVG in mm, its y pointing down. `0 -` keeps `-0` out of the markup. */
const mm = (v: number): number => v / 100
const up = (v: number): number => (0 - v) / 100 || 0

/** A dot is a line to itself: the round caps draw it. */
function pathOf(stroke: number[]): string {
  const points: string[] = []
  for (let i = 0; i < stroke.length; i += 2) points.push(`${mm(stroke[i]!)} ${up(stroke[i + 1]!)}`)
  return `M${(points.length > 1 ? points : [points[0], points[0]]).join('L')}`
}

const frame = computed(() => {
  const all = props.drawing.strokes.flat()
  const xs = all.filter((_, i) => i % 2 === 0).map(mm)
  const ys = all.filter((_, i) => i % 2 === 1).map(up)
  const pen = mm(GROOVE)
  const x = Math.min(...xs) - pen / 2
  const y = Math.min(...ys) - pen / 2
  return { x, y, w: Math.max(...xs) + pen / 2 - x, h: Math.max(...ys) + pen / 2 - y }
})
</script>

<template>
  <svg
    role="img"
    aria-label="Dein Tag"
    :viewBox="`${frame.x} ${frame.y} ${frame.w} ${frame.h}`"
    :width="frame.w * PX"
    :height="frame.h * PX"
    class="h-auto max-w-full"
  >
    <path
      v-for="(stroke, i) in props.drawing.strokes"
      :key="i"
      :d="pathOf(stroke)"
      :stroke-width="mm(GROOVE)"
      fill="none"
      stroke="currentColor"
      stroke-linecap="round"
      stroke-linejoin="round"
    />
    <line
      v-for="([x1, y1, x2, y2], i) in props.drawing.webs"
      :key="i"
      :x1="mm(x1!)"
      :y1="up(y1!)"
      :x2="mm(x2!)"
      :y2="up(y2!)"
      :stroke-width="mm(WEB)"
      class="stroke-surface-container-lowest"
    />
  </svg>
</template>
