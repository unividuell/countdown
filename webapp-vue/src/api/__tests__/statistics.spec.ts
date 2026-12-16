import { describe, expect, it, vi } from 'vitest'
import * as client from '../client'
import { getGameShares, getGameWins } from '../statistics'

vi.mock('../client', async (orig) => ({ ...(await orig<typeof client>()), apiFetch: vi.fn() }))

describe('statistics api', () => {
  it('asks per statistic', async () => {
    await getGameShares('huette')
    await getGameWins('huette')
    expect(vi.mocked(client.apiFetch).mock.calls.map(([path]) => path)).toEqual([
      '/api/communities/huette/statistics/games',
      '/api/communities/huette/statistics/wins',
    ])
  })
})
