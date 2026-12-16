<script setup lang="ts">
/**
 * "How did the standings come about": one line per player, the sum of their points.
 *
 *     Punkteverlauf            60 Runden  ↺     ↺ again, while running ⏸ / ▶
 *       │         ┊   ╱─● Fry 45
 *       │    ___╱─┊──╱──● Leel
 *     ▔▔▔▔ ▔▔▔▔ ▔▔▔▔
 *     Leel Fry  Kif                            the legend selects; none selected: all alike
 *
 * The lines run in once when the card comes into view. Starts on the viewer, so that they find
 * themselves; several can be selected, to compare.
 */
import { computed, ref, useTemplateRef } from 'vue'
import IconPause from '~icons/lucide/pause'
import IconPlay from '~icons/lucide/play'
import IconReplay from '~icons/lucide/rotate-ccw'
import type { PointsHistory, RosterMemberResponse } from '@/api/types'
import LineChart from '@/ui/chart/LineChart.vue'
import type { LineSeries } from '@/ui/chart/lines'
import { useEntrance } from '@/ui/chart/useEntrance'
import { prefersReducedMotion } from '@/ui/motion'
import { roundLabel } from '@/ui/ramp/posterText'

const props = defineProps<{
  history: PointsHistory
  members: RosterMemberResponse[]
  meId?: string | undefined
}>()

const root = useTemplateRef<HTMLElement>('root')
// The same length however many rounds: a long edition runs faster, not longer.
const { progress, playing, play, pause } = useEntrance(root, 8000)
/** Nothing would move, so there is nothing to play. */
const still = prefersReducedMotion()

const control = computed(() => {
  if (playing.value) return { icon: IconPause, label: 'Pause', act: pause }
  if (progress.value < 1) return { icon: IconPlay, label: 'Weiter', act: play }
  return { icon: IconReplay, label: 'Nochmal abspielen', act: play }
})

const numbers = computed(() => props.history.rounds.map((r) => r.number))
// Every line starts at 0, one step before the first round.
const xs = computed(() => [(numbers.value[0] ?? 0) - 1, ...numbers.value])

const series = computed<LineSeries[]>(() =>
  props.members.map((m) => {
    let sum = 0
    const points = props.history.points[m.userId] ?? numbers.value.map(() => 0)
    return {
      key: m.userId,
      label: m.shortName,
      color: m.bgColorHex,
      values: [0, ...points.map((p) => (sum += p))],
    }
  }),
)

// Only where it begins within the picture: without a phase one there is nothing to divide.
const phaseTwo = computed(() => {
  const at = props.history.rounds.findIndex((r) => r.awardRule === 'CLOSEST_ONLY')
  return at > 0 ? { x: xs.value[at]!, label: 'Phase 2' } : null
})

// `null` until the viewer touches the legend: then it is them.
const picked = ref<string[] | null>(null)
const selected = computed(() => {
  const ids = picked.value ?? (props.meId === undefined ? [] : [props.meId])
  return props.members.map((m) => m.userId).filter((id) => ids.includes(id))
})

function toggle(userId: string) {
  picked.value = selected.value.includes(userId)
    ? selected.value.filter((id) => id !== userId)
    : [...selected.value, userId]
}

// One row up to eight chips, then two: any four letters fit in the ~39px that leaves on a phone.
const columns = computed(() => {
  const chips = props.members.length
  return chips <= 8 ? chips : Math.ceil(chips / 2)
})

const caption = computed(() => {
  const count = numbers.value.length
  if (progress.value === 1) return `${count} ${count === 1 ? 'Runde' : 'Runden'}`

  const first = xs.value[0]!
  const at = first + progress.value * (xs.value.at(-1)! - first)
  return `Runde ${roundLabel(numbers.value.findLast((n) => n <= at) ?? numbers.value[0]!)}`
})
</script>

<template>
  <div
    ref="root"
    data-test="points-history-card"
    class="round-bleed flex aspect-square flex-col gap-1.5 bg-inverse-surface px-4 pt-4 pb-[44px] text-inverse-on-surface sm:rounded-xl"
  >
    <p v-if="numbers.length === 0 || members.length === 0" class="m-auto text-center text-sm">
      Noch keine Runde abgeschlossen.
    </p>

    <template v-else>
      <div class="flex items-center gap-2 whitespace-nowrap">
        <span class="self-baseline truncate font-bold">Punkteverlauf</span>
        <span class="ml-auto self-baseline text-[13px] tabular-nums">{{ caption }}</span>
        <!-- 44px to tap, without making the head taller. -->
        <button
          v-if="!still"
          type="button"
          data-test="points-play"
          class="-my-3 -mr-3 flex size-11 cursor-pointer items-center justify-center"
          :aria-label="control.label"
          @click="control.act()"
        >
          <component :is="control.icon" class="size-5" />
        </button>
      </div>

      <div class="min-h-0 flex-1">
        <LineChart
          label="Punkteverlauf je Spieler"
          :xs="xs"
          :series="series"
          :selected="selected"
          :x-labels="[
            `Runde ${roundLabel(numbers[0]!)}`,
            numbers.length > 1 ? roundLabel(numbers.at(-1)!) : '',
          ]"
          :marker="phaseTwo"
          :progress="progress"
        />
      </div>

      <div
        data-test="points-legend"
        role="group"
        aria-label="Spieler"
        class="grid gap-x-1 text-[11px] leading-none"
        :style="{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }"
      >
        <button
          v-for="m in members"
          :key="m.userId"
          type="button"
          class="chart-own flex h-11 min-w-0 cursor-pointer flex-col items-center justify-center gap-1"
          :class="{ 'opacity-70': selected.length > 0 && !selected.includes(m.userId) }"
          :style="{ '--own': m.bgColorHex }"
          :aria-pressed="selected.includes(m.userId)"
          @click="toggle(m.userId)"
        >
          <span class="h-1 w-full rounded-full bg-(--chart-own)" />
          <span class="max-w-full truncate">{{ m.shortName }}</span>
        </button>
      </div>
    </template>
  </div>
</template>
