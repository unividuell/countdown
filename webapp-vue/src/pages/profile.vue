<script setup lang="ts">
import { computed } from 'vue'
import CommunityProfileBlock from '@/profile/CommunityProfileBlock.vue'
import GlobalProfileBlock from '@/profile/GlobalProfileBlock.vue'
import { useCommunities } from '@/communities/useCommunities'

const { active, severalCommunities } = useCommunities()

// A member of exactly one community edits that community, the same as on its own profile page.
const sole = computed(() => (active.value.length === 1 ? active.value[0]! : null))
</script>

<template>
  <!-- Outside a community there is no shell to set the column: the same one by hand. -->
  <section class="mx-auto sm:max-w-xl space-y-6 py-8">
    <h1 class="text-xl font-semibold">Profil</h1>
    <CommunityProfileBlock
      v-if="sole"
      :key="sole.slug"
      :slug="sole.slug"
      :community-name="sole.name"
      sole
    />
    <GlobalProfileBlock v-else :several-communities="severalCommunities" />
  </section>
</template>
