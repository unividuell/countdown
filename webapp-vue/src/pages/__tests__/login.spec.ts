import { afterEach, describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { nextTick } from 'vue'
import Login from '@/pages/login.vue'

describe('login.vue', () => {
  afterEach(() => vi.restoreAllMocks())

  it('navigates to the server login entry (server decides github vs test picker)', async () => {
    const assign = vi.fn()
    vi.stubGlobal('location', { assign } as unknown as Location)
    const wrapper = mount(Login)
    await wrapper.get('[data-test="login-github"]').trigger('click')
    expect(assign).toHaveBeenCalledWith('/login/start')
  })

  it('spins until the browser has left, and is usable again on the way back', async () => {
    vi.stubGlobal('location', { assign: vi.fn() } as unknown as Location)
    const button = mount(Login).get('[data-test="login-github"]')

    await button.trigger('click')
    expect(button.attributes('aria-busy')).toBe('true')

    // Back from GitHub: the browser restores the page as it was left, spinner and all.
    window.dispatchEvent(new Event('pageshow'))
    await nextTick()
    expect(button.attributes('aria-busy')).toBe('false')
  })
})
