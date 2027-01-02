<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { getInviteName, joinByToken } from '@/api/communities'
import { ApiError } from '@/api/client'
import { useAuth } from '@/auth/useAuth'
import { useLogin } from '@/auth/useLogin'
import { stashPostLoginRedirect } from '@/auth/postLoginRedirect'
import { useCommunities } from '@/communities/useCommunities'
import { communityPath } from '@/communities/routes'
import ActionButton from '@/ui/ActionButton.vue'

// Public so an invited stranger sees WHO is inviting before GitHub asks them anything.
definePage({ meta: { public: true } })

const route = useRoute('/join/[token]')
const router = useRouter()
const { status } = useAuth()
const { leaving, login } = useLogin()
const { refresh: refreshCommunities } = useCommunities()
const state = ref<'loading' | 'invited' | 'error'>('loading')
const name = ref('')
const message = ref('')

/** Only the server's answer to a removed member names the community; any other 403 does not. */
function removedFrom(e: ApiError): string | null {
  const body = e.body as { communityName?: string } | undefined
  return e.status === 403 ? (body?.communityName ?? null) : null
}

function explain(e: unknown): string {
  if (e instanceof ApiError) {
    const community = removedFrom(e)
    if (community !== null) {
      return `Du wurdest aus „${community}“ entfernt. Nur ein Spielleiter kann dich wieder zulassen.`
    }
    if (e.status === 410) return 'Dieser Einladungslink ist abgelaufen.'
    if (e.status === 404) return 'Dieser Einladungslink ist ungültig.'
  }
  return 'Der Beitritt hat nicht geklappt. Bitte lade die Seite neu.'
}

async function accept(): Promise<void> {
  try {
    const r = await joinByToken(route.params.token)

    // The list was loaded before this join. Stale, it takes a member of two communities for a
    // member of one, and the profile page would save to the wrong scope.
    refreshCommunities().catch((e) => console.error('could not reload the community list', e))

    await router.replace(communityPath(r.slug))
  } catch (e) {
    state.value = 'error'
    message.value = explain(e)
  }
}

onMounted(async () => {
  // Signed in, following an invite link IS the acceptance — including the return trip from OAuth.
  if (status.value === 'authenticated') return accept()
  try {
    name.value = (await getInviteName(route.params.token)).name
    state.value = 'invited'
  } catch (e) {
    state.value = 'error'
    message.value = explain(e)
  }
})

function signIn(): void {
  // The route is public now, so the auth guard no longer stashes the destination for us.
  stashPostLoginRedirect(route.fullPath)
  login()
}
</script>

<template>
  <section class="mx-auto max-w-md py-8 text-center">
    <p v-if="state === 'loading'" class="text-sm text-on-surface-variant">
      Einladung wird geprüft…
    </p>

    <template v-else-if="state === 'invited'">
      <p class="mb-6 text-base">Du bist zu „{{ name }}“ eingeladen.</p>
      <ActionButton filled data-test="join-accept" class="min-h-11" :busy="leaving" @click="signIn">
        Beitreten
      </ActionButton>
    </template>

    <p v-else class="text-sm text-error">{{ message }}</p>
  </section>
</template>
