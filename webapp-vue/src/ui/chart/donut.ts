import { arc, pie } from 'd3-shape'
import type { PieArcDatum } from 'd3-shape'

export interface DonutSlice {
  key: string
  label: string
  value: number
}

export interface DonutGeometry {
  key: string
  label: string
  value: number
  /** Where the slice begins, in radians clockwise from 12 o'clock. */
  startAngle: number
  path: string
  labelAt: { x: number; y: number; rotate: number; fontSize: number } | null
}

const PAD_ANGLE = 0.018
const CORNER_RADIUS = 3
const INNER = 0.42
const FONT_SIZES = [12, 11, 10]

/** Rough glyph width of the label font, as a fraction of its size. */
const GLYPH = 0.6

/**
 * Sorted (value desc, label 'de'), laid out around (0,0) for outer radius `r`. Zero-value slices
 * are dropped. A label runs along the radius, in the largest size that fits, else none:
 *
 *      ╲ ring ╱
 *       ╲████╱     thick: arc length at mid radius must hold the font height
 *        ╲██╱      long: the name must fit between inner and outer edge
 */
export function layoutDonut(
  slices: DonutSlice[],
  r: number,
): { inner: number; arcs: DonutGeometry[] } {
  const inner = r * INNER
  const sorted = slices
    .filter((s) => s.value > 0)
    .sort((a, b) => b.value - a.value || a.label.localeCompare(b.label, 'de'))

  const shape = arc<PieArcDatum<DonutSlice>>()
    .innerRadius(inner)
    .outerRadius(r)
    .cornerRadius(CORNER_RADIUS)
  const midRadius = (inner + r) / 2
  const mid = arc().innerRadius(midRadius).outerRadius(midRadius)
  const pieces = pie<DonutSlice>()
    .value((s) => s.value)
    .sort(null)
    .padAngle(PAD_ANGLE)(sorted)

  const arcs = pieces.map((p): DonutGeometry => {
    const { key, label, value } = p.data
    const [x, y] = mid.centroid({
      innerRadius: midRadius,
      outerRadius: midRadius,
      startAngle: p.startAngle,
      endAngle: p.endAngle,
    })

    // 0° = 12 o'clock; labels on the left half are flipped to stay upright
    const a = (((p.startAngle + p.endAngle) / 2) * 180) / Math.PI
    const thick = (p.endAngle - p.startAngle - PAD_ANGLE) * midRadius
    const fontSize = FONT_SIZES.find(
      (f) => thick >= f + 2 && label.length * f * GLYPH <= r - inner - 8,
    )

    return {
      key,
      label,
      value,
      startAngle: p.startAngle,
      path: shape(p) ?? '',
      labelAt: fontSize ? { x, y, rotate: a < 180 ? a - 90 : a + 90, fontSize } : null,
    }
  })

  return { inner, arcs }
}

/**
 * The fan: at `t` = 0 every slice is turned back onto 12 o'clock, stacked; by `t` = 1 each has
 * swung clockwise into place, the last slice travelling furthest. Ease-out cubic, so the slices
 * shoot out and settle.
 *
 *     t=0  │        t=.5  ╲│╱        t=1   ◔ in place
 *
 * Returns the slice's rotation in degrees.
 */
export function fanRotation(startAngle: number, t: number): number {
  const eased = 1 - (1 - t) ** 3
  return t >= 1 ? 0 : -((startAngle * 180) / Math.PI) * (1 - eased)
}

/** Labels would pile up on the stacked slices: they fade in over the last 40 % of the fan. */
export function fanLabelOpacity(t: number): number {
  return Math.min(1, Math.max(0, (t - 0.6) / 0.4))
}
