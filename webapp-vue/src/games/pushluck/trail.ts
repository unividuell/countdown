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
