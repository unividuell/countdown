<script setup lang="ts">
import { useLogin } from '@/auth/useLogin'
import ActionButton from '@/ui/ActionButton.vue'

definePage({ meta: { public: true } })

const { leaving, login } = useLogin()
</script>

<template>
  <section class="mx-auto max-w-sm py-16 text-center">
    <h1 class="mb-6 text-xl font-semibold">Sign in</h1>
    <ActionButton filled data-test="login-github" class="min-h-11" :busy="leaving" @click="login">
      Login with GitHub
    </ActionButton>
  </section>
</template>
