/**
 * Where a tag may be painted on the trophy's upper face, in 1/100 mm seen from above.
 *
 *            35 mm
 *        ╭───────────╮    rim side
 *        │     ·     │    · = origin; x right, y outward
 *        ╰──╮     ╭──╯
 *            ╰───╯        bore side
 *
 * The sides are straight, top and bottom are arcs around the ring's axis.
 */
export type Point = readonly [x: number, y: number]

/** Widths of the pen, of the webs in a stencil, and of the thinnest wall that holds. */
export const PEN = 250
export const WEB = 180
export const NARROW = 100

/** From the ring's axis to the field's middle. */
export const RING_CENTRE = 4190

export const FIELD = { halfWidth: 1750, inner: 3230, outer: 5150 }

/**
 * Whether the middle of the pen may go here: the field, half a pen inside. The server checks the
 * same (`TagDrawing`), pinned by `shared/trophy-tag/field-vectors.json`.
 */
export function inField(x: number, y: number): boolean {
  const squared = x * x + (y + RING_CENTRE) ** 2
  return (
    Math.abs(x) <= FIELD.halfWidth - PEN / 2 &&
    squared >= (FIELD.inner + PEN / 2) ** 2 &&
    squared <= (FIELD.outer - PEN / 2) ** 2
  )
}
