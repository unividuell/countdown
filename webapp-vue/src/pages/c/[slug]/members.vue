<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import {
  demoteMember,
  listMembers,
  promoteMember,
  readmitMember,
  removeMember,
} from '@/api/communities'
import type { MemberResponse } from '@/api/types'
import { useCommunityContext } from '@/communities/context'
import { useAdminGuard } from '@/communities/useAdminGuard'
import MemberAccount from '@/members/MemberAccount.vue'

useAdminGuard()
const { community } = useCommunityContext()
const slug = community.value.slug
const all = ref<MemberResponse[]>([])
const error = ref<string | null>(null)
const active = computed(() => all.value.filter((m) => m.status === 'ACTIVE'))
const removed = computed(() => all.value.filter((m) => m.status === 'REMOVED'))

const BUTTON = 'min-h-11 cursor-pointer rounded border px-3'

const zone = computed(() => community.value.edition?.targetTimezone ?? 'Europe/Berlin')

async function load(): Promise<void> {
  all.value = await listMembers(slug)
}
async function run(fn: () => Promise<void>): Promise<void> {
  error.value = null
  try {
    await fn()
    await load()
  } catch (e) {
    error.value =
      (e as { status?: number }).status === 409
        ? 'Die Community braucht mindestens einen Admin.'
        : 'Aktion fehlgeschlagen.'
  }
}
onMounted(load)
</script>

<template>
  <section class="mx-auto max-w-lg py-8">
    <h1 class="mb-4 text-xl font-semibold">Mitglieder</h1>
    <p v-if="error" class="mb-3 text-sm text-error">{{ error }}</p>

    <ul>
      <li v-for="m in active" :key="m.userId" data-test="member" class="border-b py-3 text-sm">
        <MemberAccount :member="m" :zone="zone" />

        <div class="mt-2 flex flex-wrap gap-2">
          <button
            v-if="!m.isAdmin"
            :class="BUTTON"
            @click="run(() => promoteMember(slug, m.userId))"
          >
            Zu Admin
          </button>
          <button v-else :class="BUTTON" @click="run(() => demoteMember(slug, m.userId))">
            Admin entz.
          </button>
          <button
            data-test="remove"
            :class="`${BUTTON} text-error`"
            @click="run(() => removeMember(slug, m.userId))"
          >
            Entfernen
          </button>
        </div>
      </li>
    </ul>

    <template v-if="removed.length">
      <h2 class="mt-8 mb-2 text-lg font-semibold">Entfernt</h2>
      <ul>
        <li
          v-for="m in removed"
          :key="m.userId"
          data-test="removed-member"
          class="border-b py-3 text-sm"
        >
          <MemberAccount :member="m" :zone="zone" />

          <button
            data-test="readmit"
            :class="`${BUTTON} mt-2`"
            @click="run(() => readmitMember(slug, m.userId))"
          >
            Wieder zulassen
          </button>
        </li>
      </ul>
    </template>
  </section>
</template>
