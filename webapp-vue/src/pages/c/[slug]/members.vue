<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { DateTime } from 'luxon'
import { useClipboard } from '@vueuse/core'
import {
  demoteMember,
  generateInvite,
  getInvite,
  listMembers,
  promoteMember,
  readmitMember,
  removeMember,
  revokeInvite,
} from '@/api/communities'
import type { InviteResponse, MemberResponse } from '@/api/types'
import { useCommunityContext } from '@/communities/context'
import { useAdminGuard } from '@/communities/useAdminGuard'
import MemberAccount from '@/members/MemberAccount.vue'
import SectionCard from '@/ui/SectionCard.vue'

useAdminGuard()
const { community } = useCommunityContext()
const slug = community.value.slug
const all = ref<MemberResponse[]>([])
const error = ref<string | null>(null)
const invite = ref<InviteResponse | null>(null)
const { copy, copied } = useClipboard()
const active = computed(() => all.value.filter((m) => m.status === 'ACTIVE'))
const removed = computed(() => all.value.filter((m) => m.status === 'REMOVED'))

const BUTTON = 'min-h-11 cursor-pointer rounded border px-3'
const LIST = 'divide-y divide-outline'
/** The account on the left, its buttons stacked on the right. */
const ROW = 'flex items-start gap-3 py-4 text-sm first:pt-0 last:pb-0'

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

const inviteUrl = computed(() =>
  invite.value ? `${window.location.origin}${invite.value.url}` : null,
)
/** UTC like the other dates on this page, and saying so, e.g. `2030-01-01 14:30 UTC`. */
const inviteExpiry = computed(() =>
  invite.value
    ? DateTime.fromISO(invite.value.expiresAt, { zone: 'utc' }).toFormat("yyyy-MM-dd HH:mm 'UTC'")
    : null,
)

onMounted(async () => {
  invite.value = await getInvite(slug)
})

async function regenerate(): Promise<void> {
  invite.value = await generateInvite(slug)
}
async function revoke(): Promise<void> {
  await revokeInvite(slug)
  invite.value = null
}
</script>

<template>
  <section class="mx-auto max-w-lg space-y-6 py-8">
    <h1 class="text-xl font-semibold">Mitglieder</h1>

    <SectionCard title="Einladungslink">
      <template v-if="inviteUrl">
        <p class="break-all text-sm">
          <code>{{ inviteUrl }}</code>
        </p>
        <p data-test="invite-expiry" class="mt-1 text-sm text-on-surface-variant">
          gültig bis {{ inviteExpiry }}
        </p>
        <div class="mt-2 flex flex-wrap gap-2 text-sm">
          <button :class="BUTTON" @click="copy(inviteUrl)">
            {{ copied ? 'Kopiert!' : 'Kopieren' }}
          </button>
          <button :class="BUTTON" @click="regenerate">Neu generieren</button>
          <button data-test="revoke-invite" :class="`${BUTTON} text-error`" @click="revoke">
            Widerrufen
          </button>
        </div>
      </template>
      <template v-else>
        <p class="mb-2 text-sm text-on-surface-variant">Kein aktiver Einladungslink.</p>
        <button data-test="generate-invite" :class="`${BUTTON} text-sm`" @click="regenerate">
          Einladungslink erzeugen
        </button>
      </template>
    </SectionCard>

    <SectionCard title="Aktiv">
      <p v-if="error" class="mb-3 text-sm text-error">{{ error }}</p>

      <ul :class="LIST">
        <li v-for="m in active" :key="m.userId" data-test="member" :class="ROW">
          <MemberAccount :member="m" class="min-w-0 flex-1" />

          <div class="flex w-28 shrink-0 flex-col gap-2">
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
    </SectionCard>

    <SectionCard v-if="removed.length" title="Entfernt">
      <ul :class="LIST">
        <li v-for="m in removed" :key="m.userId" data-test="removed-member" :class="ROW">
          <MemberAccount :member="m" class="min-w-0 flex-1" />

          <button
            data-test="readmit"
            :class="`${BUTTON} shrink-0`"
            @click="run(() => readmitMember(slug, m.userId))"
          >
            Wieder zulassen
          </button>
        </li>
      </ul>
    </SectionCard>
  </section>
</template>
