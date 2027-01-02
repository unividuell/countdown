<script setup lang="ts">
/** One section of an admin page: its heading and content on a card. */
import RoundSurface from './RoundSurface.vue'

defineProps<{ title: string }>()
</script>

<template>
  <RoundSurface>
    <h2 class="mb-3 font-medium">{{ title }}</h2>
    <slot />
  </RoundSurface>
</template>
