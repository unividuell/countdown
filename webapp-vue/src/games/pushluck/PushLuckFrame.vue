<script setup lang="ts">
// The board's box: as wide as the card's content, square. The reveal leaves it, so the switch
// changes height.
</script>

<template>
  <div data-test="push-luck-frame" class="relative flex aspect-square w-full flex-col">
    <slot />
  </div>
</template>
