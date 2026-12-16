import { line } from 'd3-shape'

export interface LineSeries {
  key: string
  label: string
  /** Any CSS colour; the chart fits its lightness to the ground (`chart-own`). */
  color: string
  /** One value per entry of `xs`. */
  values: number[]
}

/** Room around the plot: tick labels, the marker's name, x labels; the line ends carry names. */
const MARGIN = { left: 28, right: 58, top: 14, bottom: 18 }

const STEPS = [1, 2, 5]

/** 0 and the multiples of a round step (1, 2, 5, 10, 20, …) up to `max`, at most five in all. */
export function ticksUpTo(max: number): number[] {
  for (let scale = 1; ; scale *= 10) {
    for (const s of STEPS) {
      const step = s * scale
      if (max / step < 5)
        return Array.from({ length: Math.floor(max / step) + 1 }, (_, i) => i * step)
    }
  }
}

/** The line's height at `x`, between two points as drawn: straight, also across a missing round. */
export function valueAt(xs: number[], values: number[], x: number): number {
  const next = xs.findIndex((v) => v > x)
  if (next === -1) return values.at(-1) ?? 0
  if (next === 0) return values[0] ?? 0

  const [x0, x1] = [xs[next - 1]!, xs[next]!]
  const [v0, v1] = [values[next - 1]!, values[next]!]
  return v0 + ((x - x0) / (x1 - x0)) * (v1 - v0)
}

/**
 * Label positions at least `gap` apart and none below `max`, in the order of the input:
 *
 *     10, 12  ──►  10, 22          98, 100 (max 100)  ──►  88, 100
 */
export function spread(ys: number[], { gap, max }: { gap: number; max: number }): number[] {
  const order = ys.map((y, i) => ({ y, i })).sort((a, b) => a.y - b.y || a.i - b.i)

  // Down first, then back up from the lower edge.
  for (let k = 1; k < order.length; k++) order[k]!.y = Math.max(order[k]!.y, order[k - 1]!.y + gap)
  let floor = max
  for (let k = order.length - 1; k >= 0; k--) {
    order[k]!.y = Math.min(order[k]!.y, floor)
    floor = order[k]!.y - gap
  }

  const out = new Array<number>(ys.length)
  for (const { y, i } of order) out[i] = y
  return out
}

/** Scales, ticks and paths of several series over the same `xs`, with one shared y scale from 0. */
export function layoutLines(input: {
  xs: number[]
  series: LineSeries[]
  width: number
  height: number
}) {
  const { xs, series, width, height } = input
  const plot = {
    left: MARGIN.left,
    right: Math.max(MARGIN.left, width - MARGIN.right),
    top: MARGIN.top,
    bottom: Math.max(MARGIN.top, height - MARGIN.bottom),
  }

  const first = xs[0] ?? 0
  const span = Math.max(1, (xs.at(-1) ?? 0) - first)
  const top = Math.max(1, ...series.flatMap((s) => s.values))
  const x = (v: number) => plot.left + ((v - first) / span) * (plot.right - plot.left)
  const y = (v: number) => plot.bottom - (v / top) * (plot.bottom - plot.top)

  const draw = line<number>()
    .x((_, i) => x(xs[i]!))
    .y((v) => y(v))

  return {
    plot,
    x,
    y,
    ticks: ticksUpTo(top),
    paths: series.map((s) => ({ key: s.key, path: draw(s.values) ?? '' })),
  }
}
