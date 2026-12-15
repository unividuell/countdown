import { ref } from 'vue'
import { getGameShares } from '@/api/statistics'
import type { GameShare } from '@/api/types'

/** Game shares of one community; state is per instance. `load()` fetches once. */
export function useGameShares(slug: string) {
  const shares = ref<GameShare[] | null>(null)
  const state = ref<'idle' | 'loading' | 'ready' | 'failed'>('idle')

  async function load(): Promise<void> {
    if (state.value === 'loading' || state.value === 'ready') return
    state.value = 'loading'

    try {
      shares.value = await getGameShares(slug)
      state.value = 'ready'
    } catch {
      state.value = 'failed'
    }
  }

  return { shares, state, load }
}
