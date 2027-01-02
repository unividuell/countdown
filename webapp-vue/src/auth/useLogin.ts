import { useEventListener } from '@vueuse/core'
import { readonly, ref, type Ref } from 'vue'
import { useAuth } from '@/auth/useAuth'

/**
 * Login for a button: `leaving` from the click until the browser has gone to the login page.
 *
 * Coming back, the browser may restore this page as it was left, spinner and all; `pageshow` is
 * the event that tells.
 */
export function useLogin(): { leaving: Readonly<Ref<boolean>>; login: () => void } {
  const { loginWithGitHub } = useAuth()
  const leaving = ref(false)

  useEventListener(window, 'pageshow', () => (leaving.value = false))

  function login(): void {
    leaving.value = true
    loginWithGitHub()
  }

  return { leaving: readonly(leaving), login }
}
