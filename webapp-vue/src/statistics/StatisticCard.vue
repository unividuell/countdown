<script setup lang="ts">
/**
 * The ground and the head every statistic shares; the chart goes into the default slot.
 *
 *     Title            detail [action]
 *     ┌ chart ───────────────────────┐
 *     └──────────────────────────────┘
 *                · · ● · ·               44px left free for the carousel's dots
 *
 * `empty` stands in for head and chart. With neither title nor slot it is a placeholder.
 */
defineProps<{ title?: string; detail?: string; empty?: string | undefined }>()
</script>

<template>
  <div
    class="round-bleed flex aspect-square flex-col gap-1.5 bg-inverse-surface px-4 pt-4 pb-[44px] text-inverse-on-surface sm:rounded-xl"
  >
    <p v-if="empty" class="m-auto text-center text-sm">{{ empty }}</p>

    <template v-else>
      <div
        v-if="title"
        data-test="statistic-head"
        class="flex items-center gap-2 whitespace-nowrap"
      >
        <span class="self-baseline truncate font-bold">{{ title }}</span>
        <span class="ml-auto self-baseline text-[13px] tabular-nums">{{ detail }}</span>
        <slot name="action" />
      </div>
      <slot />
    </template>
  </div>
</template>
