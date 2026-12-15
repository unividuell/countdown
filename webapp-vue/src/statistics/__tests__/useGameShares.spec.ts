import { beforeEach, describe, expect, it, vi } from 'vitest'
import * as client from '@/api/client'
import { useGameShares } from '../useGameShares'

vi.mock('@/api/client', async (orig) => ({
  ...(await orig<typeof client>()),
  apiFetch: vi.fn(),
}))
const apiFetch = vi.mocked(client.apiFetch)

describe('useGameShares', () => {
  // Braces: a returned mock would be run by vitest as the teardown.
  beforeEach(() => {
    apiFetch.mockReset()
  })

  it('fetches once', async () => {
    apiFetch.mockResolvedValue([{ id: 'a', displayName: 'Alpha', rounds: 3 }])
    const g = useGameShares('huette')
    await Promise.all([g.load(), g.load()])
    await g.load()
    expect(apiFetch).toHaveBeenCalledTimes(1)
    expect(apiFetch).toHaveBeenCalledWith('/api/communities/huette/statistics/games')
    expect(g.state.value).toBe('ready')
    expect(g.shares.value).toHaveLength(1)
  })

  it('says failed on error', async () => {
    apiFetch.mockRejectedValue(new Error('boom'))
    const g = useGameShares('huette')
    await g.load()
    expect(g.state.value).toBe('failed')
    expect(g.shares.value).toBeNull()
  })
})
