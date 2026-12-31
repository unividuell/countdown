import { describe, expect, it, vi } from 'vitest'
import { useStatistic } from '../useStatistic'

describe('useStatistic', () => {
  it('fetches once', async () => {
    const fetch = vi.fn().mockResolvedValue([1, 2])
    const s = useStatistic(fetch)
    await Promise.all([s.load(), s.load()])
    await s.load()
    expect(fetch).toHaveBeenCalledTimes(1)
    expect(s.state.value).toBe('ready')
    expect(s.data.value).toEqual([1, 2])
  })

  it('says failed on error and tries again when asked', async () => {
    const fetch = vi.fn().mockRejectedValueOnce(new Error('boom')).mockResolvedValue([1])
    const s = useStatistic(fetch)
    await s.load()
    expect(s.state.value).toBe('failed')
    expect(s.data.value).toBeNull()

    await s.load()
    expect(s.state.value).toBe('ready')
  })
})
