/**
 * One dot per click of a run. A click at stage `c` risks `(c − 1) × stepPercent` percent; the roll
 * burst it iff it fell below that. The margin is how far above the risk the roll landed — the
 * smaller, the closer the call.
 */
export interface TrailDot {
  click: number
  risk: number
  margin: number
  /** `0` far from the risk, `1` at the edge or burst. */
  heat: number
  burst: boolean
}

/** Margin in percentage points at which a dot has cooled to 0. Provisional, tuned in the lab. */
export const HEAT_SPAN = 25

export function trailOf(rolls: readonly number[], stepPercent: number): TrailDot[] {
  return rolls.map((roll, index) => {
    const click = index + 1
    const risk = (click - 1) * stepPercent
    const margin = roll - risk
    const burst = margin < 0
    const heat = burst ? 1 : Math.min(1, Math.max(0, 1 - margin / HEAT_SPAN))

    return { click, risk, margin, heat, burst }
  })
}

/**
 * The heat once more, as hatching in the theme's ink: it reads where the player's colour does not
 * (white on the light board). Cool is bare; hotter, the lines close in from 6.6 px to 2.5 px apart.
 */
export function hatchOf(heat: number): Record<string, string> {
  if (heat < 0.125) return {}

  const period = (8 - 5.5 * heat).toFixed(1)
  const ink = 'color-mix(in oklab, var(--color-on-surface) 55%, transparent)'

  return {
    backgroundImage: `repeating-linear-gradient(-45deg, ${ink} 0 1px, transparent 1px ${period}px)`,
  }
}
