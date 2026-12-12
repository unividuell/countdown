import { describe, expect, it } from 'vitest'
import { HEAT_SPAN, hatchOf, trailOf } from '@/games/pushluck/trail'

describe('trailOf', () => {
  it('derives risk, margin and the burst per click', () => {
    const trail = trailOf([50, 0, 3], 1)

    expect(trail.map((dot) => dot.risk)).toEqual([0, 1, 2])
    expect(trail.map((dot) => dot.margin)).toEqual([50, -1, 1])
    expect(trail.map((dot) => dot.burst)).toEqual([false, true, false])
    expect(trail.map((dot) => dot.click)).toEqual([1, 2, 3])
  })

  it('is hottest at margin 0 and cold from the span on', () => {
    const [edge, cold, warm] = trailOf([0, HEAT_SPAN, HEAT_SPAN / 5], 0)

    expect(edge!.heat).toBe(1)
    expect(cold!.heat).toBe(0)
    expect(warm!.heat).toBeCloseTo(0.8)
  })

  it('burns the burst at full heat', () => {
    const [, burst] = trailOf([50, 0], 5)

    expect(burst!.burst).toBe(true)
    expect(burst!.heat).toBe(1)
  })

  it('has no dots without rolls', () => {
    expect(trailOf([], 3)).toEqual([])
  })
})

describe('hatchOf', () => {
  it('leaves cool dots bare and closes the lines in as the heat rises', () => {
    const period = (heat: number) =>
      Number(/transparent 1px ([\d.]+)px/u.exec(hatchOf(heat).backgroundImage ?? '')?.[1])

    expect(hatchOf(0)).toEqual({})
    expect(period(0.25)).toBe(6.6)
    expect(period(1)).toBe(2.5)
  })
})
