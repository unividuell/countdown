import { ref, shallowRef } from 'vue'

/** One statistic's answer; state is per instance. `load()` fetches once, again only after a failure. */
export function useStatistic<T>(fetch: () => Promise<T>) {
  const data = shallowRef<T | null>(null)
  const state = ref<'idle' | 'loading' | 'ready' | 'failed'>('idle')

  async function load(): Promise<void> {
    if (state.value === 'loading' || state.value === 'ready') return
    state.value = 'loading'

    try {
      data.value = await fetch()
      state.value = 'ready'
    } catch {
      state.value = 'failed'
    }
  }

  return { data, state, load }
}
