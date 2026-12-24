<script setup lang="ts">
/**
 * The players as chips in their own colour, in roster order; a tap toggles one, selected is bold.
 *
 *     ▔▔▔▔ ▔▔▔▔ ▔▔▔▔
 *     LEEL FRY  KFKR
 */
import { computed } from 'vue'
import type { RosterMemberResponse } from '@/api/types'

const props = defineProps<{ members: RosterMemberResponse[]; selected: string[] }>()
const emit = defineEmits<{ toggle: [userId: string] }>()

// One row up to eight chips, then two: that leaves ~38px on a phone. Any four letters fit; the
// widest in bold (WWWW: 45px) reach into the gap, which reads better than an ellipsis.
const columns = computed(() => {
  const chips = props.members.length
  return chips <= 8 ? chips : Math.ceil(chips / 2)
})
</script>

<template>
  <div
    role="group"
    aria-label="Spieler"
    class="grid gap-x-1 text-[11px] leading-none"
    :style="{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }"
  >
    <button
      v-for="m in members"
      :key="m.userId"
      type="button"
      class="chart-own flex h-7 min-w-0 cursor-pointer flex-col items-center justify-center gap-1"
      :class="{ 'opacity-70': selected.length > 0 && !selected.includes(m.userId) }"
      :style="{ '--own': m.bgColorHex }"
      :aria-pressed="selected.includes(m.userId)"
      @click="emit('toggle', m.userId)"
    >
      <span class="h-1 w-full rounded-full bg-(--chart-own)" />
      <span class="whitespace-nowrap" :class="{ 'font-bold': selected.includes(m.userId) }">{{
        m.shortName
      }}</span>
    </button>
  </div>
</template>
