import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import * as api from '@/api/communities'
import { ApiError } from '@/api/client'

const replace = vi.fn()
vi.mock('vue-router', () => ({
  useRouter: () => ({ replace }),
  useRoute: () => ({ params: { token: 'A7K2MP' }, fullPath: '/join/A7K2MP' }),
}))

const { auth, stash, refreshList } = vi.hoisted(() => ({
  refreshList: vi.fn(),
  auth: {
    status: { value: 'authenticated' as 'authenticated' | 'anonymous' },
    loginWithGitHub: vi.fn(),
  },
  stash: vi.fn(),
}))
vi.mock('@/auth/useAuth', () => ({ useAuth: () => auth }))
vi.mock('@/auth/postLoginRedirect', () => ({ stashPostLoginRedirect: stash }))
vi.mock('@/communities/useCommunities', () => ({
  useCommunities: () => ({ refresh: refreshList }),
}))

// A fresh vi.spyOn on an already-spied api function reuses that spy's call history —
// without this, the "signed in" tests' joinByToken calls leak into the "signed out"
// describe's not.toHaveBeenCalled() assertion.
afterEach(() => vi.restoreAllMocks())

const page = async () => (await import('@/pages/join/[token].vue')).default

describe('join page — signed in', () => {
  beforeEach(() => {
    replace.mockReset()
    refreshList.mockReset().mockResolvedValue(undefined)
    auth.status.value = 'authenticated'
  })

  it('joins and goes straight to the community', async () => {
    vi.spyOn(api, 'joinByToken').mockResolvedValue({ name: 'Team', slug: 'team' })
    mount(await page())
    await flushPromises()
    expect(refreshList).toHaveBeenCalled()
    expect(replace).toHaveBeenCalledWith('/c/team/')
  })

  it('tells a removed member who can let them back in', async () => {
    vi.spyOn(api, 'joinByToken').mockRejectedValue(
      new ApiError(403, 'forbidden', { communityName: 'Team' }),
    )
    const w = mount(await page())
    await flushPromises()
    expect(w.text()).toContain(
      'Du wurdest aus „Team“ entfernt. Nur ein Spielleiter kann dich wieder zulassen.',
    )
  })

  it('claims no removal on a 403 that names no community', async () => {
    vi.spyOn(api, 'joinByToken').mockRejectedValue(new ApiError(403, 'forbidden'))
    const w = mount(await page())
    await flushPromises()
    expect(w.text()).not.toContain('entfernt')
    expect(w.text()).toContain('Der Beitritt hat nicht geklappt. Bitte lade die Seite neu.')
  })

  it('still goes there when the community list cannot be reloaded', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    refreshList.mockRejectedValueOnce(new Error('boom'))
    vi.spyOn(api, 'joinByToken').mockResolvedValue({ name: 'Team', slug: 'team' })
    mount(await page())
    await flushPromises()
    expect(replace).toHaveBeenCalledWith('/c/team/')
  })

  it('shows expired on 410', async () => {
    vi.spyOn(api, 'joinByToken').mockRejectedValue(new ApiError(410, 'gone'))
    const w = mount(await page())
    await flushPromises()
    expect(w.text()).toMatch(/abgelaufen/i)
  })
})

describe('join page — signed out', () => {
  beforeEach(() => {
    auth.status.value = 'anonymous'
    auth.loginWithGitHub.mockReset()
    stash.mockReset()
  })

  it('names the inviting community instead of joining', async () => {
    const join = vi.spyOn(api, 'joinByToken')
    vi.spyOn(api, 'getInviteName').mockResolvedValue({ name: 'Hütte Hütte' })
    const w = mount(await page())
    await flushPromises()
    expect(w.text()).toContain('Hütte Hütte')
    expect(join).not.toHaveBeenCalled()
  })

  it('remembers the destination before sending the visitor to GitHub', async () => {
    vi.spyOn(api, 'getInviteName').mockResolvedValue({ name: 'Hütte Hütte' })
    const w = mount(await page())
    await flushPromises()
    await w.get('[data-test="join-accept"]').trigger('click')
    expect(stash).toHaveBeenCalledWith('/join/A7K2MP')
    expect(auth.loginWithGitHub).toHaveBeenCalled()
  })

  it('shows the invalid message on 404', async () => {
    vi.spyOn(api, 'getInviteName').mockRejectedValue(new ApiError(404, 'nope'))
    const w = mount(await page())
    await flushPromises()
    expect(w.text()).toMatch(/ungültig/i)
  })

  it('spins while the browser leaves for the login', async () => {
    vi.spyOn(api, 'getInviteName').mockResolvedValue({ name: 'Team' })
    const w = mount(await page())
    await flushPromises()

    await w.get('[data-test=join-accept]').trigger('click')
    expect(w.get('[data-test=join-accept]').attributes('aria-busy')).toBe('true')
  })
})
