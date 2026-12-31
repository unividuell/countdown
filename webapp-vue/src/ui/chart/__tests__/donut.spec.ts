import { describe, expect, it } from 'vitest'
import { fanLabelOpacity, fanRotation, layoutDonut } from '../donut'

const s = (key: string, value: number, label = key) => ({ key, label, value })

describe('layoutDonut', () => {
  it('orders largest first, ties by name', () => {
    const { arcs } = layoutDonut([s('c', 3), s('b', 5), s('a', 5)], 100)
    expect(arcs.map((a) => a.key)).toEqual(['a', 'b', 'c'])
  })

  it('drops zero-value slices', () => {
    const { arcs } = layoutDonut([s('a', 1), s('b', 0)], 100)
    expect(arcs.map((a) => a.key)).toEqual(['a'])
  })

  it('labels a slice in 12px when it fits', () => {
    const { arcs } = layoutDonut([s('a', 1, 'Mische')], 100)
    expect(arcs[0]!.labelAt?.fontSize).toBe(12)
  })

  it('steps down to 10px for a long name in a thin slice', () => {
    // band 50px wide: 12px fits 6 chars, 11px 7, 10px 8
    const { arcs } = layoutDonut([s('a', 1, 'Hochstap'), s('b', 1, 'x')], 100)
    expect(arcs.find((a) => a.key === 'a')?.labelAt?.fontSize).toBe(10)
  })

  it('drops the label when even 10px does not fit', () => {
    const { arcs } = layoutDonut([s('a', 1, 'Ein sehr langer Name')], 100)
    expect(arcs[0]!.labelAt).toBeNull()
  })

  it('flips labels on the left half', () => {
    const { arcs } = layoutDonut([s('a', 1), s('b', 1)], 100)
    // a centred at 90 degrees, b at 270
    expect(arcs[0]!.labelAt?.rotate).toBeCloseTo(0)
    expect(arcs[1]!.labelAt?.rotate).toBeCloseTo(360)
  })

  it('draws a single slice as a full ring', () => {
    const { arcs } = layoutDonut([s('a', 1)], 100)
    expect(arcs[0]!.path).not.toBe('')
    expect(arcs[0]!.labelAt).not.toBeNull()
  })

  it('inner is 0.42 r', () => {
    expect(layoutDonut([s('a', 1)], 100).inner).toBeCloseTo(42)
  })
})

describe('fan', () => {
  it("starts every slice turned back to 12 o'clock and ends in place", () => {
    expect(fanRotation(Math.PI, 0)).toBeCloseTo(-180)
    expect(fanRotation(Math.PI, 1)).toBe(0)
  })

  it('eases out: most of the way is covered early', () => {
    // ease-out cubic at half time: 7/8 of the way
    expect(fanRotation(Math.PI, 0.5)).toBeCloseTo(-22.5)
  })

  it('shows the labels only once the slices have nearly settled', () => {
    expect(fanLabelOpacity(0.5)).toBe(0)
    expect(fanLabelOpacity(0.8)).toBeCloseTo(0.5)
    expect(fanLabelOpacity(1)).toBe(1)
  })

  it("carries each slice's start angle", () => {
    const { arcs } = layoutDonut([s('a', 1), s('b', 1)], 100)
    expect(arcs[0]!.startAngle).toBe(0)
    expect(arcs[1]!.startAngle).toBeCloseTo(Math.PI)
  })
})
