import { describe, expect, it } from 'vitest'
import { GLOW_FROM, GLOW_TO, glowOf } from '../glow'

describe('glowOf', () => {
  it('starts dimmer than the plain button', () => {
    expect(glowOf(0)).toBe(GLOW_FROM)
    expect(GLOW_FROM).toBeLessThan(1)
  })

  it('brightens most at first, then levels off below its ceiling', () => {
    const steps = [0, 1, 5, 10, 15, 30].map(glowOf)
    const gains = [1, 5, 10, 15].map((n) => glowOf(n + 1) - glowOf(n))

    expect(steps).toEqual([...steps].sort((a, b) => a - b))
    expect(gains).toEqual([...gains].sort((a, b) => b - a))
    expect(glowOf(30)).toBeLessThan(GLOW_TO)
  })

  it('is mostly lit by the clicks a run usually reaches', () => {
    const span = GLOW_TO - GLOW_FROM

    expect(glowOf(10) - GLOW_FROM).toBeGreaterThan(0.75 * span)
  })
})
