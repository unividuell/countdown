/**
 * The button glows hotter with every click, like a wire before it blows. Few runs pass ~15 clicks,
 * so the glow rises fast and levels off: 1 − e^(−n / GLOW_CLICKS) of the way from dim to bright.
 *
 *   clicks  0     3     6     10    15
 *   glow    0.70  1.05  1.27  1.43  1.53
 *
 * A CSS brightness factor: below 1 dims the red, above 1 lights it up.
 */
export const GLOW_FROM = 0.7
export const GLOW_TO = 1.6
/** Clicks for ~63 % of the way. */
export const GLOW_CLICKS = 6

export function glowOf(clicks: number): number {
  return GLOW_FROM + (GLOW_TO - GLOW_FROM) * (1 - Math.exp(-clicks / GLOW_CLICKS))
}
