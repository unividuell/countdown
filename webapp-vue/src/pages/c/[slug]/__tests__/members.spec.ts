import { afterEach, describe, expect, it, vi, beforeEach } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import * as api from '@/api/communities'
import { ApiError } from '@/api/client'
import type { MemberResponse } from '@/api/types'

vi.mock('vue-router', () => ({
  useRoute: () => ({ params: { slug: 'team' } }),
  useRouter: () => ({ replace: vi.fn() }),
}))
vi.mock('@/communities/context', () => ({
  useCommunityContext: () => ({
    community: {
      value: {
        id: '1',
        name: 'Team',
        slug: 'team',
        edition: null,
        viewerIsAdmin: true,
      },
    },
    refresh: vi.fn(),
  }),
}))

describe('members admin page', () => {
  const amy: MemberResponse = {
    userId: 'u1',
    identity: { username: 'Zwerg', avatar: { shortName: 'ZWRG', bgColorHex: '#8e44ad' } },
    githubLogin: 'amy-gh',
    githubName: 'Amy Muster',
    provider: 'github',
    status: 'ACTIVE',
    isAdmin: true,
    joinedAt: '2027-01-01T23:30:00Z',
  }
  const bob: MemberResponse = {
    userId: 'u2',
    identity: { username: 'Bob', avatar: { shortName: 'BOB', bgColorHex: '#111111' } },
    githubLogin: 'bob42',
    githubName: 'Bob',
    provider: 'test',
    status: 'ACTIVE',
    isAdmin: false,
    joinedAt: '2026-12-14T12:00:00Z',
  }
  const eve: MemberResponse = {
    ...bob,
    userId: 'u3',
    identity: { username: 'Eve', avatar: { shortName: 'EVE', bgColorHex: '#222222' } },
    githubLogin: 'eve-x',
    githubName: null,
    provider: 'github',
    status: 'REMOVED',
  }

  async function mounted(members: MemberResponse[]) {
    const list = vi.spyOn(api, 'listMembers').mockResolvedValue(members)
    vi.spyOn(api, 'getInvite').mockResolvedValue(null)
    const Members = (await import('@/pages/c/[slug]/members.vue')).default
    const w = mount(Members)
    await flushPromises()
    return { w, list }
  }

  afterEach(() => vi.restoreAllMocks())

  it('shows who is behind each member', async () => {
    const { w } = await mounted([amy, bob, eve])
    const rows = w.findAll('[data-test=member]')
    expect(rows).toHaveLength(2)

    expect(rows[0]!.text()).toContain('Zwerg')
    expect(rows[0]!.text()).toContain('ZWRG')
    expect(rows[0]!.get('[data-test=github-link]').attributes('href')).toBe(
      'https://github.com/amy-gh',
    )
    expect(rows[0]!.get('[data-test=github-name]').text()).toBe('Amy Muster')
    expect(rows[0]!.text()).toContain('seit 2027-01-01') // UTC

    expect(rows[1]!.find('[data-test=github-link]').exists()).toBe(false) // a test account
    expect(rows[1]!.text()).toContain('bob42')
    expect(rows[1]!.find('[data-test=github-name]').exists()).toBe(false) // same as shown
  })

  it('removes a member and reloads the list', async () => {
    const remove = vi.spyOn(api, 'removeMember').mockResolvedValue(undefined)
    const { w, list } = await mounted([bob])
    list.mockResolvedValue([{ ...bob, status: 'REMOVED' }])
    await w.get('[data-test=remove]').trigger('click')
    await flushPromises()
    expect(remove).toHaveBeenCalledWith('team', 'u2')
    expect(w.findAll('[data-test=member]')).toHaveLength(0)
    expect(w.findAll('[data-test=removed-member]')).toHaveLength(1)
  })

  it('lets a removed member back in', async () => {
    const readmit = vi.spyOn(api, 'readmitMember').mockResolvedValue(undefined)
    const { w, list } = await mounted([amy, eve])
    const removed = w.findAll('[data-test=removed-member]')
    expect(removed).toHaveLength(1)
    expect(removed[0]!.text()).toContain('Eve')

    list.mockResolvedValue([amy, { ...eve, status: 'ACTIVE' }])
    await removed[0]!.get('[data-test=readmit]').trigger('click')
    await flushPromises()
    expect(readmit).toHaveBeenCalledWith('team', 'u3')
    expect(w.findAll('[data-test=member]')).toHaveLength(2)
  })

  it('gives every section its own headed card', async () => {
    const { w } = await mounted([amy, eve])
    const cards = w.findAll('[data-test=round-surface]')
    expect(cards.map((c) => c.get('h2').text())).toEqual(['Einladungslink', 'Aktiv', 'Entfernt'])
  })

  it('has no removed section while nobody was removed', async () => {
    const { w } = await mounted([amy, bob])
    expect(w.text()).not.toContain('Entfernt')
  })

  it('spins only on the clicked button and leaves the other rows usable', async () => {
    let done!: () => void
    const pending = new Promise<void>((resolve) => (done = resolve))
    vi.spyOn(api, 'removeMember').mockReturnValue(pending)
    const { w } = await mounted([amy, bob])
    const [first, second] = w.findAll('[data-test=remove]')
    const busy = () => w.findAll('[aria-busy=true]').map((b) => b.element)

    await first!.trigger('click')
    expect(busy()).toEqual([first!.element])
    expect(second!.attributes('disabled')).toBeUndefined()

    done()
    await flushPromises()
    expect(busy()).toEqual([])
  })

  it('says that a community needs an admin', async () => {
    vi.spyOn(api, 'removeMember').mockRejectedValue(new ApiError(409, 'conflict'))
    const { w } = await mounted([amy])
    await w.get('[data-test=remove]').trigger('click')
    await flushPromises()
    expect(w.text()).toContain('Die Community braucht mindestens einen Admin.')
  })
})

describe('members page — invite link', () => {
  beforeEach(() => {
    vi.spyOn(api, 'listMembers').mockResolvedValue([])
  })

  afterEach(() => vi.restoreAllMocks())

  async function mounted() {
    const Members = (await import('@/pages/c/[slug]/members.vue')).default
    const w = mount(Members)
    await flushPromises()

    return w
  }

  it('shows the current invite link and can revoke it', async () => {
    vi.spyOn(api, 'getInvite').mockResolvedValue({
      url: '/join/tok',
      expiresAt: '2030-01-01T00:00:00Z',
    })
    const revoke = vi.spyOn(api, 'revokeInvite').mockResolvedValue(undefined as never)
    const w = await mounted()
    expect(w.text()).toContain('/join/tok')

    await w.get('[data-test=revoke-invite]').trigger('click')
    await flushPromises()

    expect(revoke).toHaveBeenCalledWith('team')
    expect(w.text()).not.toContain('/join/tok')
  })

  it('says until when the link is valid, in UTC', async () => {
    vi.spyOn(api, 'getInvite').mockResolvedValue({
      url: '/join/tok',
      expiresAt: '2030-01-01T14:30:00Z',
    })
    const w = await mounted()

    expect(w.get('[data-test=invite-expiry]').text()).toBe('gültig bis 2030-01-01 14:30 UTC')
  })

  it('generates an invite link and shows it', async () => {
    vi.spyOn(api, 'getInvite').mockResolvedValue(null)
    vi.spyOn(api, 'generateInvite').mockResolvedValue({
      url: '/join/tok123',
      expiresAt: '2030-01-01T00:00:00Z',
    })
    const w = await mounted()

    await w.get('[data-test=generate-invite]').trigger('click')
    await flushPromises()

    expect(w.text()).toContain('/join/tok123')
  })

  it('holds both link buttons while one of them runs, and says when it fails', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.spyOn(api, 'getInvite').mockResolvedValue({
      url: '/join/tok',
      expiresAt: '2030-01-01T00:00:00Z',
    })
    let fail!: (e: unknown) => void
    vi.spyOn(api, 'revokeInvite').mockReturnValue(new Promise((_, reject) => (fail = reject)))
    const w = await mounted()
    const revoke = w.get('[data-test=revoke-invite]')
    const regenerate = w.get('[data-test=regenerate-invite]')

    await revoke.trigger('click')
    expect(revoke.attributes('aria-busy')).toBe('true')
    expect(regenerate.attributes('aria-busy')).toBe('false')
    expect(regenerate.attributes('disabled')).toBeDefined()

    fail(new ApiError(500, 'Server Error', null))
    await flushPromises()
    expect(regenerate.attributes('disabled')).toBeUndefined()
    expect(w.text()).toContain('/join/tok')
    expect(w.text()).toContain('Aktion fehlgeschlagen.')
  })
})
