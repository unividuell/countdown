import { describe, expect, it } from 'vitest'
import { layoutLines, spread, ticksUpTo, valueAt } from '../lines'

describe('ticksUpTo', () => {
  it('counts in round steps, at most five', () => {
    expect(ticksUpTo(1)).toEqual([0, 1])
    expect(ticksUpTo(45)).toEqual([0, 10, 20, 30, 40])
    expect(ticksUpTo(198)).toEqual([0, 50, 100, 150])
    expect(ticksUpTo(1200)).toEqual([0, 500, 1000])
  })
})

describe('valueAt', () => {
  // No round on -4: the line runs straight across the gap.
  const xs = [-6, -5, -3]

  it('interpolates between rounds, across gaps too', () => {
    expect(valueAt(xs, [0, 1, 5], -5.5)).toBe(0.5)
    expect(valueAt(xs, [0, 1, 5], -4)).toBe(3)
  })

  it('holds at both ends', () => {
    expect(valueAt(xs, [0, 1, 5], -9)).toBe(0)
    expect(valueAt(xs, [0, 1, 5], 2)).toBe(5)
  })
})

describe('spread', () => {
  it('leaves labels with room where they are', () => {
    expect(spread([10, 40], { gap: 12, max: 100 })).toEqual([10, 40])
  })

  it('pushes close labels apart, keeping their order', () => {
    expect(spread([40, 10, 12], { gap: 12, max: 100 })).toEqual([40, 10, 22])
  })

  it('moves up instead of past the lower edge', () => {
    expect(spread([98, 99, 100], { gap: 12, max: 100 })).toEqual([76, 88, 100])
  })
})

describe('layoutLines', () => {
  const layout = layoutLines({
    xs: [-3, -2, -1],
    series: [
      { key: 'a', label: 'A', color: '#fff', values: [0, 1, 4] },
      { key: 'b', label: 'B', color: '#fff', values: [0, 0, 0] },
    ],
    width: 300,
    height: 200,
  })

  it('spans the plot with one shared scale', () => {
    const { left, right, top, bottom } = layout.plot
    expect(layout.x(-3)).toBe(left)
    expect(layout.x(-1)).toBe(right)
    expect(layout.y(0)).toBe(bottom)
    expect(layout.y(4)).toBe(top)
  })

  it('leaves room for the longest name with its value', () => {
    const right = (label: string, value: number) =>
      layoutLines({
        xs: [-1, 0],
        series: [{ key: 'b', label, color: '#fff', values: [0, value] }],
        width: 300,
        height: 200,
      }).plot.right
    // Measured, bold 11px: "HRMS 134" is 58px wide, "MMMM 134" 64px, each 11px off the line's end.
    expect(right('HRMS', 134)).toBeLessThanOrEqual(300 - 11 - 64)
    expect(right('HRMS', 134)).toBeLessThan(right('HRMS', 24))
    expect(right('FRY', 24)).toBeGreaterThan(right('HRMS', 24))
  })

  it('leaves room for four-digit ticks', () => {
    const left = (value: number) =>
      layoutLines({
        xs: [-1, 0],
        series: [{ key: 'a', label: 'A', color: '#fff', values: [0, value] }],
        width: 300,
        height: 200,
      }).plot.left
    // "1000" ends 6px left of the plot.
    expect(left(1200)).toBeGreaterThanOrEqual(6 + 4 * 6.7)
    expect(left(120)).toBe(left(12))
  })

  it('draws a line per series', () => {
    expect(layout.paths.map((p) => p.key)).toEqual(['a', 'b'])
    expect(layout.paths[1]!.path).toMatch(/^M.*L.*L/)
  })

  it('survives a chart nobody scored in', () => {
    const flat = layoutLines({
      xs: [-2, -1],
      series: [{ key: 'b', label: 'B', color: '#fff', values: [0, 0] }],
      width: 300,
      height: 200,
    })
    expect(flat.paths[0]!.path).not.toContain('NaN')
  })
})
