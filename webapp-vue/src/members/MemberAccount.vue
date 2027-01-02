<script setup lang="ts">
/**
 * A member with the account behind the name, for the admin's list. A nickname is free text; the
 * GitHub login is what tells a stranger from a friend.
 */
import { computed } from 'vue'
import { DateTime } from 'luxon'
import type { MemberResponse } from '@/api/types'
import Avatar from '@/ui/Avatar.vue'

const props = defineProps<{ member: MemberResponse; zone: string }>()

/** The GitHub name, unless it is what the row is already headed with. */
const otherName = computed(() =>
  props.member.githubName === props.member.identity.username ? null : props.member.githubName,
)

// In the community's own zone, never the browser's.
const joined = computed(() =>
  props.member.status === 'ACTIVE' && props.member.joinedAt !== null
    ? DateTime.fromISO(props.member.joinedAt, { zone: props.zone })
        .setLocale('de')
        .toFormat('d. MMM yyyy')
    : null,
)
</script>

<template>
  <div class="flex gap-3">
    <Avatar v-bind="member.identity.avatar" class="shrink-0" />
    <div class="min-w-0 wrap-anywhere">
      <p class="text-base font-medium">
        {{ member.identity.username }}
        <span v-if="member.isAdmin" class="text-sm font-normal text-on-surface-variant"
          >· Admin</span
        >
      </p>
      <p class="text-on-surface-variant">
        <a
          v-if="member.provider === 'github'"
          data-test="github-link"
          :href="`https://github.com/${member.githubLogin}`"
          target="_blank"
          rel="noopener"
          class="text-primary hover:underline"
          >{{ member.githubLogin }}</a
        >
        <template v-else>{{ member.githubLogin }}</template>
        <template v-if="otherName">
          · <span data-test="github-name">{{ otherName }}</span>
        </template>
      </p>
      <p v-if="joined" class="text-on-surface-variant">seit {{ joined }}</p>
    </div>
  </div>
</template>
