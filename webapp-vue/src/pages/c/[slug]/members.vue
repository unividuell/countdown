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
import ActionButton from '@/ui/ActionButton.vue'
import SectionCard from '@/ui/SectionCard.vue'
import { useKeyedAction } from '@/ui/useAction'

useAdminGuard()
const { community } = useCommunityContext()
const slug = community.value.slug
const all = ref<MemberResponse[]>([])
const invite = ref<InviteResponse | null>(null)
const { copy, copied } = useClipboard()
const active = computed(() => all.value.filter((m) => m.status === 'ACTIVE'))
const removed = computed(() => all.value.filter((m) => m.status === 'REMOVED'))

const LIST = 'divide-y divide-outline'
/** The account on the left, its buttons stacked on the right. */
const ROW = 'flex items-start gap-3 py-4 text-sm first:pt-0 last:pb-0'

async function load(): Promise<void> {
  all.value = await listMembers(slug)
}
const { isBusy, error, run } = useKeyedAction((e) =>
  (e as { status?: number }).status === 409
    ? 'Die Community braucht mindestens einen Admin.'
    : 'Aktion fehlgeschlagen.',
)
/** [key] names the clicked button, e.g. `remove:u1`; the list is reloaded before it comes free. */
function change(key: string, fn: () => Promise<void>): Promise<void> {
  return run(key, async () => {
    await fn()
    await load()
  })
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

const { isBusy: isInviteBusy, error: inviteError, run: runInvite } = useKeyedAction()

function regenerate(): Promise<void> {
  return runInvite('regenerate', async () => {
    invite.value = await generateInvite(slug)
  })
}
function revoke(): Promise<void> {
  return runInvite('revoke', async () => {
    await revokeInvite(slug)
    invite.value = null
  })
}
</script>

<template>
  <section class="mx-auto sm:max-w-lg space-y-6 py-8">
    <h1 class="text-xl font-semibold">Mitglieder</h1>

    <SectionCard title="Einladungslink">
      <template v-if="inviteUrl">
        <p class="break-all text-sm">
          <code>{{ inviteUrl }}</code>
        </p>
        <p data-test="invite-expiry" class="mt-1 text-sm text-on-surface-variant">
          gültig bis {{ inviteExpiry }}
        </p>
        <!-- Revoking and renewing hold each other: the later answer would win over the later click. -->
        <div class="mt-3 flex flex-wrap justify-end gap-2 text-sm">
          <ActionButton class="min-h-11" @click="copy(inviteUrl)">
            {{ copied ? 'Kopiert!' : 'Kopieren' }}
          </ActionButton>
          <ActionButton
            data-test="regenerate-invite"
            class="min-h-11"
            :busy="isInviteBusy('regenerate')"
            :disabled="isInviteBusy('revoke')"
            @click="regenerate"
          >
            Neu generieren
          </ActionButton>
          <ActionButton
            data-test="revoke-invite"
            class="min-h-11 text-error"
            :busy="isInviteBusy('revoke')"
            :disabled="isInviteBusy('regenerate')"
            @click="revoke"
          >
            Widerrufen
          </ActionButton>
        </div>
      </template>
      <template v-else>
        <p class="text-sm text-on-surface-variant">Kein aktiver Einladungslink.</p>
        <div class="mt-3 flex justify-end text-sm">
          <ActionButton
            data-test="generate-invite"
            class="min-h-11"
            :busy="isInviteBusy('regenerate')"
            @click="regenerate"
          >
            Einladungslink erzeugen
          </ActionButton>
        </div>
      </template>
      <p v-if="inviteError" class="mt-3 text-sm text-error">{{ inviteError }}</p>
    </SectionCard>

    <SectionCard title="Aktiv">
      <p v-if="error" class="mb-3 text-sm text-error">{{ error }}</p>

      <ul :class="LIST">
        <li v-for="m in active" :key="m.userId" data-test="member" :class="ROW">
          <MemberAccount :member="m" class="min-w-0 flex-1" />

          <div class="flex min-w-36 shrink-0 flex-col gap-2">
            <ActionButton
              v-if="!m.isAdmin"
              class="min-h-11"
              :busy="isBusy(`promote:${m.userId}`)"
              @click="change(`promote:${m.userId}`, () => promoteMember(slug, m.userId))"
            >
              Zu Admin
            </ActionButton>
            <ActionButton
              v-else
              class="min-h-11"
              :busy="isBusy(`demote:${m.userId}`)"
              @click="change(`demote:${m.userId}`, () => demoteMember(slug, m.userId))"
            >
              Admin entz.
            </ActionButton>
            <ActionButton
              data-test="remove"
              class="min-h-11 text-error"
              :busy="isBusy(`remove:${m.userId}`)"
              @click="change(`remove:${m.userId}`, () => removeMember(slug, m.userId))"
            >
              Entfernen
            </ActionButton>
          </div>
        </li>
      </ul>
    </SectionCard>

    <SectionCard v-if="removed.length" title="Entfernt">
      <ul :class="LIST">
        <li v-for="m in removed" :key="m.userId" data-test="removed-member" :class="ROW">
          <MemberAccount :member="m" class="min-w-0 flex-1" />

          <ActionButton
            data-test="readmit"
            class="min-h-11 shrink-0"
            :busy="isBusy(`readmit:${m.userId}`)"
            @click="change(`readmit:${m.userId}`, () => readmitMember(slug, m.userId))"
          >
            Wieder zulassen
          </ActionButton>
        </li>
      </ul>
    </SectionCard>
  </section>
</template>
