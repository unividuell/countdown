import { describe, expect, it } from 'vitest'
import { cellAt, layoutWeeks, monthColumns, weekTracks, type WeeksLayout } from '../weeks'

// The card's grid area on a 375px phone.
const phone = { width: 343, height: 260 }

describe('layoutWeeks', () => {
  it('stays in one band up to about 130 rounds', () => {
    for (const weeks of [2, 7, 10, 19])
      expect(layoutWeeks({ weeks, ...phone })).toMatchObject({ bands: 1, weeksPerBand: weeks })
  })

  it('breaks 300 rounds into two bands, with cells more than twice as large', () => {
    const layout = layoutWeeks({ weeks: 44, ...phone })
    expect(layout).toMatchObject({ bands: 2, weeksPerBand: 22 })
    // One band would leave (343 - 16) / 44 - 2 = 5.4px.
    expect(layout.cell).toBeGreaterThan(12)
  })

  it('fits the box in both directions', () => {
    for (let weeks = 1; weeks <= 60; weeks++) {
      const { bands, weeksPerBand, cell } = layoutWeeks({ weeks, ...phone })
      expect(bands * weeksPerBand).toBeGreaterThanOrEqual(weeks)
      expect(16 + weeksPerBand * (cell + 2)).toBeLessThanOrEqual(phone.width + 1e-9)
      expect(bands * (11 + 7 * (cell + 2)) + (bands - 1) * 8).toBeLessThanOrEqual(
        phone.height + 1e-9,
      )
    }
  })

  it('has no negative cells before the box is measured', () => {
    expect(layoutWeeks({ weeks: 10, width: 0, height: 0 }).cell).toBe(0)
  })
})

const twoBands: WeeksLayout = { bands: 2, weeksPerBand: 3, cell: 12 }

describe('cellAt', () => {
  it('starts below the months and right of the weekdays', () => {
    expect(cellAt(twoBands, 0, 0)).toEqual({ row: 2, column: 2 })
    expect(cellAt(twoBands, 2, 6)).toEqual({ row: 8, column: 4 })
  })

  it('goes on in the next band', () => {
    expect(cellAt(twoBands, 3, 0)).toEqual({ row: 11, column: 2 })
  })
})

describe('weekTracks', () => {
  it('sizes the weekdays, the weeks, and per band the months and seven days', () => {
    const band = '11px repeat(7, 12px)'
    expect(weekTracks(twoBands)).toEqual({
      gridTemplateColumns: '16px repeat(3, 12px)',
      gridTemplateRows: `${band} 4px ${band}`,
    })
  })
})

describe('monthColumns', () => {
  /** Days from `from` on, months of 30 days. */
  const days = (from: number, count: number) =>
    Array.from({ length: count }, (_, i) => ({ day: ((from + i) % 30) + 1 }))

  it('names the first week and every week with a first of the month', () => {
    const oneBand = { bands: 1, weeksPerBand: 10, cell: 12 }
    // Day 1 of the next month is day 20 from here: week 2.
    expect(monthColumns(oneBand, days(10, 60), 0)).toEqual([
      { week: 0, index: 0 },
      { week: 2, index: 20 },
      { week: 7, index: 50 },
    ])
  })

  it('names the first week of every band', () => {
    // Week 3 has no first of the month, but nothing else would name the band.
    const wide = { ...twoBands, cell: 26 }
    expect(monthColumns(wide, days(1, 42), 0).map((n) => n.week)).toEqual([0, 3, 4])
  })

  it('drops a name that would touch the next one', () => {
    const oneBand = { bands: 1, weeksPerBand: 10, cell: 12 }
    // The last day of a month, then the first of the next, one week on.
    expect(monthColumns(oneBand, days(29 - 6, 14), 0).map((n) => n.week)).toEqual([1])
  })
})
