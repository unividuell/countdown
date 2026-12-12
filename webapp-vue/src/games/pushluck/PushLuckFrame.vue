<script setup lang="ts">
// The one box board and reveal both draw into: as wide as the card's content, square. Sharing it
// rather than two matching sizes keeps the switch to the reveal from jumping.
</script>

<template>
  <div data-test="push-luck-frame" class="relative aspect-square w-full">
    <slot />
  </div>
</template>
