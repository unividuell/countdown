/**
 * Where a tag may be painted on the trophy's upper face, in 1/100 mm seen from above.
 *
 *        ╭─────────────╮    rim side
 *         ╲     ·     ╱     · = origin, 35 mm wide here; x right, y outward
 *          ╲╭───────╮╱      bore side
 *
 *                ×          the ring's axis
 *
 * A piece of the ring: the sides point at the axis, top and bottom are arcs around it.
 */
export type Point = readonly [x: number, y: number]

/** How wide a stroke gets milled, as the words in the bore: what the screen shows. */
export const GROOVE = 200

/** In the stencil: widths of the slot for a stroke, of the webs, and of the thinnest wall that holds. */
export const PEN = 250
export const WEB = 180
export const NARROW = 100

/** From the ring's axis to the field's middle. */
export const RING_CENTRE = 4190

/** [halfWidth] holds at the field's middle. */
export const FIELD = { halfWidth: 1750, inner: 3230, outer: 5150 }

/** Between the field's middle line and its sides, seen from the axis, in radians. */
export const HALF_ANGLE = Math.atan2(FIELD.halfWidth, RING_CENTRE)

/** Half a pen inside a side is a line parallel to it, which meets the middle line this far outward. */
const PEN_INSET = 325

/**
 * Whether the middle of the pen may go here: the field, half a pen inside. The server checks the
 * same (`TagDrawing`), pinned by `shared/trophy-tag/field-vectors.json`.
 */
export function inField(x: number, y: number): boolean {
  const fromAxis = y + RING_CENTRE
  const squared = x * x + fromAxis ** 2
  return (
    Math.abs(x) * RING_CENTRE <= (fromAxis - PEN_INSET) * FIELD.halfWidth &&
    squared >= (FIELD.inner + PEN / 2) ** 2 &&
    squared <= (FIELD.outer - PEN / 2) ** 2
  )
}
