<script setup lang="ts">
import { useRouter } from 'vue-router'
import { landingFailed, resolveLandingTarget } from '@/communities/landingGuard'
import ActionButton from '@/ui/ActionButton.vue'
import { useAction } from '@/ui/useAction'

// The landing redirect is resolved in a router guard before this route commits, so on
// the happy path this component never renders. It exists for the failure case.
const router = useRouter()

const { busy, run } = useAction()

// No message from `useAction`: a failure keeps the error view, which already says so.
function retry(): Promise<void> {
  return run(async () => {
    const target = await resolveLandingTarget()
    if (!target) {
      landingFailed.value = true
      return
    }
    // Only clear the error view once the navigation has actually moved the user away
    // from here: router.replace() resolves (not rejects) on an aborted/cancelled
    // navigation, so a failed move must not be mistaken for success and must leave the
    // retry affordance in place instead of rendering an empty '/' over a dead session.
    const failure = await router.replace(target).catch((e: unknown) => {
      console.error('navigation failed', e)
      return e
    })
    if (!failure) landingFailed.value = false
  })
}
</script>

<template>
  <section v-if="landingFailed" class="mx-auto max-w-md py-8 text-center">
    <h1 class="mb-2 text-lg font-semibold">Etwas ist schiefgelaufen</h1>
    <p class="mb-4 text-sm text-on-surface-variant">
      Deine Spielgemeinschaften konnten nicht geladen werden.
    </p>
    <ActionButton data-test="landing-retry" class="min-h-11 text-sm" :busy="busy" @click="retry">
      Erneut versuchen
    </ActionButton>
  </section>
</template>
