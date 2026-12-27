/**
 * Tells painting from moving by the number of fingers, without a mode to switch:
 *
 *   one finger / left button    → paint
 *   two fingers / right button  → move the view; two fingers also zoom
 *   wheel, trackpad             → move; with Ctrl or ⌘, or pinching, zoom
 *
 * The first of two fingers always lands alone for a moment. A second one within SECOND_FINGER_MS
 * discards the stroke begun meanwhile; later it ends the stroke and keeps it.
 */
export const SECOND_FINGER_MS = 250

/** A pinch on a trackpad reports steps of a few units, a mouse's notch 100 and more. */
const WHEEL_ZOOM = 0.01
const MAX_WHEEL_STEP = 25

export interface Pointer {
  id: number
  x: number
  y: number
  button: number
  /** When, in ms. */
  at: number
}

export interface GestureTarget {
  /** The first and every further point of a stroke, in the pointer's own coordinates. */
  paint(x: number, y: number): void
  finish(): void
  discard(): void
  move(dx: number, dy: number): void
  /** Below 1: closer. The point given stays in place. */
  zoom(factor: number, x: number, y: number): void
}

interface Spot {
  x: number
  y: number
}

type Mode =
  | { kind: 'idle' }
  | { kind: 'painting'; id: number; since: number }
  | { kind: 'dragging'; id: number }
  | { kind: 'moving'; ids: [number, number] }
  /** A gesture is over while fingers still lie on the screen: they do nothing until all are up. */
  | { kind: 'spent' }

export function createGestures(target: GestureTarget) {
  const down = new Map<number, Spot>()
  let mode: Mode = { kind: 'idle' }

  return {
    down({ id, x, y, button, at }: Pointer): void {
      if (button === 1) return
      down.set(id, { x, y })

      if (mode.kind === 'idle') {
        if (button === 2) {
          mode = { kind: 'dragging', id }
          return
        }
        mode = { kind: 'painting', id, since: at }
        target.paint(x, y)
      } else if (mode.kind === 'painting') {
        if (at - mode.since < SECOND_FINGER_MS) target.discard()
        else target.finish()
        mode = { kind: 'moving', ids: [mode.id, id] }
      }
    },

    move({ id, x, y }: Omit<Pointer, 'button' | 'at'>): void {
      const from = down.get(id)
      if (!from) return

      const before = mode.kind === 'moving' ? pair(mode.ids) : null
      down.set(id, { x, y })

      if (mode.kind === 'painting' && mode.id === id) target.paint(x, y)
      if (mode.kind === 'dragging' && mode.id === id) target.move(x - from.x, y - from.y)

      if (mode.kind === 'moving' && before && mode.ids.includes(id)) {
        const after = pair(mode.ids)
        target.move(after.x - before.x, after.y - before.y)
        target.zoom(before.span / after.span, after.x, after.y)
      }
    },

    up(id: number): void {
      if (!down.delete(id)) return

      if (mode.kind === 'painting' && mode.id === id) {
        target.finish()
        mode = { kind: 'spent' }
      } else if (mode.kind === 'dragging' && mode.id === id) {
        mode = { kind: 'spent' }
      } else if (mode.kind === 'moving' && mode.ids.includes(id)) {
        mode = { kind: 'spent' }
      }
      if (down.size === 0) mode = { kind: 'idle' }
    },

    wheel(
      e: Pick<WheelEvent, 'deltaX' | 'deltaY' | 'ctrlKey' | 'metaKey' | 'clientX' | 'clientY'>,
    ) {
      if (e.ctrlKey || e.metaKey) {
        const step = Math.max(-MAX_WHEEL_STEP, Math.min(MAX_WHEEL_STEP, e.deltaY))
        target.zoom(Math.exp(step * WHEEL_ZOOM), e.clientX, e.clientY)
      } else {
        target.move(-e.deltaX, -e.deltaY)
      }
    },

    /** The browser took the pointers away (a cancel, a hidden tab): their release may never come. */
    reset(): void {
      if (mode.kind === 'painting') target.finish()
      down.clear()
      mode = { kind: 'idle' }
    },
  }

  /** Middle and distance of two fingers. */
  function pair([a, b]: [number, number]): Spot & { span: number } {
    const p = down.get(a)!
    const q = down.get(b)!
    return {
      x: (p.x + q.x) / 2,
      y: (p.y + q.y) / 2,
      span: Math.max(1, Math.hypot(p.x - q.x, p.y - q.y)),
    }
  }
}
