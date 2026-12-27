import { afterEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { h } from 'vue'
import type { AsyncComponentLoader } from 'vue'
import { asyncPart } from '@/ui/asyncPart'

// Mounting the async wrapper itself leaves test-utils without a root instance to read text from.
function mountPart(loader: AsyncComponentLoader) {
  const part = asyncPart(loader, 'Das ging nicht.')

  return mount({ render: () => h(part) })
}

describe('asyncPart', () => {
  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it('says so when the part fails to load, e.g. a tab left open across a deploy', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const wrapper = mountPart(() => Promise.reject(new Error('chunk 404')))

    await flushPromises()

    expect(wrapper.text()).toBe('Das ging nicht.')
  })

  it('says so while a slow part loads, but not at once', async () => {
    vi.useFakeTimers()
    const wrapper = mountPart(() => new Promise(() => {}))

    await vi.advanceTimersByTimeAsync(199)
    expect(wrapper.text()).toBe('')

    await vi.advanceTimersByTimeAsync(1)
    expect(wrapper.text()).toBe('Lädt …')
  })
})
