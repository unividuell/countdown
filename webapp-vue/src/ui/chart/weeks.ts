/**
 * Days as a grid of weeks: one column per week, Monday on top, broken into bands where one band
 * would leave the cells too small.
 *
 *        Aug  Sep          band 0
 *     Mo      ▪  ▪  ▪
 *     Di  ▪   ▪  ▪  ▪      `pad` empty cells before the first day
 *     …
 *        Nov  Dez          band 1
 *     Mo  ▪   ▪  ▪
 */

/** px, matching the template's grid: the weekday column, the month row, the gaps. */
const WEEKDAY_WIDTH = 16
const MONTH_HEIGHT = 11
const CELL_GAP = 2
/** The empty row between two bands; with the gap on either side they stand 8px apart. */
const BAND_GAP = 4

const CELL_MAX = 30
const BANDS_MAX = 4
/** A month's name at 11px, so that two of them never touch. */
const MONTH_WIDTH = 26
/** Grid rows per band: the months, seven days, the gap to the next band. */
const BAND_ROWS = 9

export interface WeeksLayout {
  bands: number
  weeksPerBand: number
  /** Side of a cell in px; 0 while the box has no size. */
  cell: number
}

/** The number of bands that makes the cells largest; one more has to gain half a pixel. */
export function layoutWeeks(box: { weeks: number; width: number; height: number }): WeeksLayout {
  const withBands = (bands: number): WeeksLayout => {
    const weeksPerBand = Math.ceil(box.weeks / bands)
    const across = (box.width - WEEKDAY_WIDTH) / weeksPerBand - CELL_GAP
    const bandHeight = (box.height - (bands - 1) * (BAND_GAP + 2 * CELL_GAP)) / bands
    const down = (bandHeight - MONTH_HEIGHT) / 7 - CELL_GAP
    return { bands, weeksPerBand, cell: Math.max(0, Math.min(CELL_MAX, across, down)) }
  }

  return Array.from({ length: BANDS_MAX }, (_, i) => withBands(i + 1)).reduce((best, next) =>
    next.cell > best.cell + 0.5 ? next : best,
  )
}

/** Grid row and column (from 1) of weekday `weekday` (0 = Monday) in week `week` (from 0). */
export function cellAt(layout: WeeksLayout, week: number, weekday: number) {
  return {
    row: Math.floor(week / layout.weeksPerBand) * BAND_ROWS + weekday + 2,
    column: (week % layout.weeksPerBand) + 2,
  }
}

/** The grid's tracks, for `cellAt`'s rows and columns. */
export function weekTracks({ bands, weeksPerBand, cell }: WeeksLayout) {
  const band = `${MONTH_HEIGHT}px repeat(7, ${cell}px)`
  return {
    gridTemplateColumns: `${WEEKDAY_WIDTH}px repeat(${weeksPerBand}, ${cell}px)`,
    gridTemplateRows: Array(bands).fill(band).join(` ${BAND_GAP}px `),
  }
}

/**
 * Where a month's name goes: above the week with its first day, and above the first week of every
 * band. A name makes way for the next one in its band where the two would touch.
 */
export function monthColumns(
  layout: WeeksLayout,
  days: { day: number }[],
  pad: number,
): { week: number; index: number }[] {
  const byWeek = new Map<number, number>()
  days.forEach((d, i) => {
    const week = Math.floor((pad + i) / 7)
    const opensBand = week % layout.weeksPerBand === 0 && !byWeek.has(week)
    if (i === 0 || d.day === 1 || opensBand) byWeek.set(week, i)
  })

  const names = [...byWeek].map(([week, index]) => ({ week, index }))
  const bandOf = (week: number) => Math.floor(week / layout.weeksPerBand)
  return names.filter(({ week }, i) => {
    const next = names[i + 1]?.week
    if (next === undefined || bandOf(next) !== bandOf(week)) return true
    return (next - week) * (layout.cell + CELL_GAP) >= MONTH_WIDTH
  })
}
