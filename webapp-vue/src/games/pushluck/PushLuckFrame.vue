<script setup lang="ts">
// The one box board and reveal both draw into: as wide as the card's content, square. Sharing it
// rather than two matching sizes keeps the switch to the reveal from jumping. Square is a floor:
// content in the flow (the trails) grows it taller — `aspect-ratio` yields to it.
</script>

<template>
  <div data-test="push-luck-frame" class="relative flex aspect-square w-full flex-col">
    <slot />
  </div>
</template>
